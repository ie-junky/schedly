import { Injectable, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AvailabilityCalculator } from '../availability/availability.calculator';
import { Prisma, AppointmentStatus } from '@prisma/client';
import { addHours, addDays, isAfter, isBefore } from 'date-fns';
import { zonedTimeToUtc } from 'date-fns-tz';

export interface CreateBookingDto {
  providerId: string;
  serviceId: string;
  clientId: string;
  startTime: Date;
  endTime: Date;
  timezone: string;
  notes?: string;
  paymentMethodId?: string; // Stripe payment method ID
}

export interface CancelBookingDto {
  appointmentId: string;
  reason?: string;
  cancelledBy: string;
}

@Injectable()
export class BookingTransaction {
  constructor(
    private prisma: PrismaService,
    private paymentsService: PaymentsService,
    private notificationsService: NotificationsService,
    private availabilityCalculator: AvailabilityCalculator,
  ) {}

  /**
   * Create a new booking with transaction safety and conflict prevention
   */
  async createBooking(dto: CreateBookingDto) {
    // Validate booking time is in the future
    if (isBefore(dto.startTime, new Date())) {
      throw new BadRequestException('Cannot book appointments in the past');
    }

    // Get service details and provider information
    const [service, provider] = await Promise.all([
      this.prisma.service.findUnique({
        where: { id: dto.serviceId },
        include: {
          providers: {
            where: { providerId: dto.providerId },
          },
        },
      }),
      this.prisma.provider.findUnique({
        where: { id: dto.providerId },
        include: { user: true },
      }),
    ]);

    if (!service || service.providers.length === 0) {
      throw new BadRequestException('Invalid service or provider');
    }

    if (!provider || !provider.isActive) {
      throw new BadRequestException('Provider not available');
    }

    // Check booking advance constraints
    const now = new Date();
    const minBookingTime = addHours(now, service.minAdvanceHours);
    const maxBookingTime = addDays(now, service.maxAdvanceDays);

    if (isBefore(dto.startTime, minBookingTime)) {
      throw new BadRequestException(
        `Bookings must be made at least ${service.minAdvanceHours} hours in advance`,
      );
    }

    if (isAfter(dto.startTime, maxBookingTime)) {
      throw new BadRequestException(
        `Bookings cannot be made more than ${service.maxAdvanceDays} days in advance`,
      );
    }

    // Use Prisma transaction with Serializable isolation level for maximum safety
    return await this.prisma.$transaction(
      async (tx) => {
        // 1. Check for conflicts with a lock
        const conflicts = await tx.appointment.findFirst({
          where: {
            providerId: dto.providerId,
            status: {
              notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW],
            },
            OR: [
              {
                AND: [
                  { startTime: { lte: dto.startTime } },
                  { endTime: { gt: dto.startTime } },
                ],
              },
              {
                AND: [
                  { startTime: { lt: dto.endTime } },
                  { endTime: { gte: dto.endTime } },
                ],
              },
              {
                AND: [
                  { startTime: { gte: dto.startTime } },
                  { endTime: { lte: dto.endTime } },
                ],
              },
            ],
          },
        });

        if (conflicts) {
          throw new ConflictException('Time slot is not available');
        }

        // 2. Verify availability against rules
        const availabilityRules = await tx.availabilityRule.findMany({
          where: { providerId: dto.providerId, isActive: true },
        });

        const appointments = await tx.appointment.findMany({
          where: {
            providerId: dto.providerId,
            startTime: {
              gte: new Date(dto.startTime.getTime() - 24 * 60 * 60 * 1000), // 1 day before
              lte: new Date(dto.endTime.getTime() + 24 * 60 * 60 * 1000), // 1 day after
            },
            status: {
              notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW],
            },
          },
        });

        const isAvailable = this.availabilityCalculator.isSlotAvailable(
          dto.startTime,
          dto.endTime,
          appointments,
        );

        if (!isAvailable) {
          throw new ConflictException('Selected time slot is not available');
        }

        // 3. Create the appointment
        const appointment = await tx.appointment.create({
          data: {
            providerId: dto.providerId,
            clientId: dto.clientId,
            serviceId: dto.serviceId,
            startTime: dto.startTime,
            endTime: dto.endTime,
            timezone: dto.timezone,
            status: AppointmentStatus.SCHEDULED,
            notes: dto.notes,
          },
          include: {
            provider: {
              include: { user: true },
            },
            client: true,
            service: true,
          },
        });

        // 4. Handle payment if required
        let paymentIntent = null;
        if (service.requiresPayment && dto.paymentMethodId) {
          const amount = service.providers[0].customPrice || service.price;

          paymentIntent = await this.paymentsService.createPaymentIntent({
            appointmentId: appointment.id,
            amount: amount.toNumber(),
            currency: service.currency,
            paymentMethodId: dto.paymentMethodId,
            customerId: dto.clientId,
          });

          // Create payment record
          await tx.payment.create({
            data: {
              appointmentId: appointment.id,
              amount: amount,
              currency: service.currency,
              status: 'PENDING',
              stripePaymentIntentId: paymentIntent.id,
              stripeCustomerId: paymentIntent.customer as string,
            },
          });
        }

        // 5. Schedule notifications (outside of DB transaction for performance)
        setImmediate(() => {
          this.notificationsService.scheduleAppointmentNotifications(appointment).catch((error) => {
            console.error('Failed to schedule notifications:', error);
          });
        });

        return {
          appointment,
          paymentIntent: paymentIntent?.client_secret,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 10000,
      },
    );
  }

  /**
   * Cancel a booking with proper cleanup
   */
  async cancelBooking(dto: CancelBookingDto) {
    return await this.prisma.$transaction(async (tx) => {
      // 1. Find the appointment
      const appointment = await tx.appointment.findUnique({
        where: { id: dto.appointmentId },
        include: {
          service: true,
          payment: true,
        },
      });

      if (!appointment) {
        throw new BadRequestException('Appointment not found');
      }

      if (appointment.status === AppointmentStatus.CANCELLED) {
        throw new BadRequestException('Appointment is already cancelled');
      }

      // 2. Check cancellation policy
      const hoursUntilAppointment = Math.abs(
        (appointment.startTime.getTime() - new Date().getTime()) / (1000 * 60 * 60),
      );

      if (hoursUntilAppointment < appointment.service.cancellationHours) {
        throw new BadRequestException(
          `Appointments must be cancelled at least ${appointment.service.cancellationHours} hours in advance`,
        );
      }

      // 3. Update appointment status
      const updatedAppointment = await tx.appointment.update({
        where: { id: dto.appointmentId },
        data: {
          status: AppointmentStatus.CANCELLED,
          cancellationReason: dto.reason,
          cancelledAt: new Date(),
          cancelledBy: dto.cancelledBy,
        },
        include: {
          provider: {
            include: { user: true },
          },
          client: true,
          service: true,
        },
      });

      // 4. Handle refund if payment exists
      if (appointment.payment && appointment.payment.status === 'COMPLETED') {
        await this.paymentsService.refundPayment(appointment.payment.id);

        await tx.payment.update({
          where: { id: appointment.payment.id },
          data: { status: 'REFUNDED' },
        });
      }

      // 5. Send cancellation notification
      setImmediate(() => {
        this.notificationsService.sendCancellationNotification(updatedAppointment).catch((error) => {
          console.error('Failed to send cancellation notification:', error);
        });
      });

      return updatedAppointment;
    });
  }

  /**
   * Confirm an appointment (e.g., after successful payment)
   */
  async confirmAppointment(appointmentId: string) {
    return await this.prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.CONFIRMED,
      },
      include: {
        provider: {
          include: { user: true },
        },
        client: true,
        service: true,
      },
    });
  }

  /**
   * Mark appointment as completed
   */
  async completeAppointment(appointmentId: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });

    if (!appointment) {
      throw new BadRequestException('Appointment not found');
    }

    if (appointment.endTime > new Date()) {
      throw new BadRequestException('Cannot complete future appointments');
    }

    return await this.prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.COMPLETED,
      },
    });
  }

  /**
   * Mark appointment as no-show
   */
  async markNoShow(appointmentId: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });

    if (!appointment) {
      throw new BadRequestException('Appointment not found');
    }

    if (appointment.endTime > new Date()) {
      throw new BadRequestException('Cannot mark future appointments as no-show');
    }

    return await this.prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.NO_SHOW,
      },
    });
  }
}