/**
 * Booking Service
 * Handles all booking-related business logic with Durable Object coordination
 */

import { Env, Appointment, AppointmentStatus, CreateBookingRequest } from '../types';
import { ConflictError, ValidationError, NotFoundError } from '../middleware/error';

export class BookingService {
  constructor(private env: Env) {}

  /**
   * Create a new booking with double-booking prevention
   */
  async createBooking(userId: string, request: CreateBookingRequest) {
    // Validate request times
    const startTime = new Date(request.startTime);
    const endTime = new Date(request.endTime);
    const now = new Date();

    if (startTime >= endTime) {
      throw new ValidationError('End time must be after start time');
    }

    if (startTime <= now) {
      throw new ValidationError('Cannot book appointments in the past');
    }

    // Get service and provider information
    const [service, provider, providerService] = await Promise.all([
      this.env.DB.prepare(`
        SELECT * FROM services WHERE id = ? AND is_active = 1
      `).bind(request.serviceId).first(),

      this.env.DB.prepare(`
        SELECT * FROM providers WHERE id = ? AND is_active = 1
      `).bind(request.providerId).first(),

      this.env.DB.prepare(`
        SELECT * FROM provider_services
        WHERE provider_id = ? AND service_id = ? AND is_active = 1
      `).bind(request.providerId, request.serviceId).first()
    ]);

    if (!service) {
      throw new NotFoundError('Service');
    }

    if (!provider) {
      throw new NotFoundError('Provider');
    }

    if (!providerService) {
      throw new ValidationError('Provider does not offer this service');
    }

    // Validate booking advance constraints
    const hoursUntilStart = (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);
    const daysUntilStart = hoursUntilStart / 24;

    if (hoursUntilStart < service.min_advance_hours) {
      throw new ValidationError(
        `Bookings must be made at least ${service.min_advance_hours} hours in advance`
      );
    }

    if (daysUntilStart > service.max_advance_days) {
      throw new ValidationError(
        `Bookings cannot be made more than ${service.max_advance_days} days in advance`
      );
    }

    // Get the Durable Object for this provider
    const durableObjectId = this.env.BOOKING_COORDINATOR.idFromName(request.providerId);
    const durableObject = this.env.BOOKING_COORDINATOR.get(durableObjectId);

    // Create session ID for this booking attempt
    const sessionId = crypto.randomUUID();

    // Attempt to create the booking through the Durable Object
    const bookingRequest = {
      providerId: request.providerId,
      clientId: userId,
      serviceId: request.serviceId,
      startTime: request.startTime,
      endTime: request.endTime,
      timezone: request.timezone || 'UTC',
      notes: request.notes,
      sessionId
    };

    const response = await durableObject.fetch(
      new Request('https://do/check-and-book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingRequest)
      })
    );

    const result = await response.json() as any;

    if (!response.ok || !result.success) {
      if (response.status === 409) {
        throw new ConflictError(result.reason || 'Time slot is not available', result.conflicts);
      }
      throw new Error(result.reason || 'Failed to create booking');
    }

    // Handle payment if required
    let paymentClientSecret: string | undefined;

    if (service.requires_payment && request.paymentMethodId) {
      const amount = providerService.custom_price || service.price;

      // Create payment intent via Stripe
      const paymentIntent = await this.createPaymentIntent({
        appointmentId: result.appointment.id,
        amount: amount * 100, // Convert to cents
        currency: service.currency || 'USD',
        paymentMethodId: request.paymentMethodId,
        customerId: userId
      });

      // Store payment record
      await this.env.DB.prepare(`
        INSERT INTO payments (
          id, appointment_id, amount, currency, status,
          stripe_payment_intent_id, stripe_customer_id,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'PENDING', ?, ?, datetime('now'), datetime('now'))
      `).bind(
        crypto.randomUUID(),
        result.appointment.id,
        amount,
        service.currency || 'USD',
        paymentIntent.id,
        paymentIntent.customer
      ).run();

      paymentClientSecret = paymentIntent.client_secret;
    }

    // Queue notifications
    await this.env.NOTIFICATION_QUEUE.send({
      type: 'booking_confirmation',
      appointmentId: result.appointment.id,
      userId,
      providerId: request.providerId
    });

    // Schedule reminder notifications
    const reminderTime = new Date(startTime.getTime() - 24 * 60 * 60 * 1000); // 24 hours before
    if (reminderTime > now) {
      await this.env.NOTIFICATION_QUEUE.send(
        {
          type: 'appointment_reminder',
          appointmentId: result.appointment.id
        },
        {
          delaySeconds: Math.floor((reminderTime.getTime() - now.getTime()) / 1000)
        }
      );
    }

    return {
      appointment: result.appointment,
      paymentClientSecret
    };
  }

  /**
   * Cancel a booking
   */
  async cancelBooking(userId: string, appointmentId: string, reason?: string) {
    // Get appointment details
    const appointment = await this.env.DB.prepare(`
      SELECT a.*, s.cancellation_hours, s.requires_payment,
             p.user_id as provider_user_id
      FROM appointments a
      JOIN services s ON a.service_id = s.id
      JOIN providers p ON a.provider_id = p.id
      WHERE a.id = ?
    `).bind(appointmentId).first<any>();

    if (!appointment) {
      throw new NotFoundError('Appointment');
    }

    // Check if user can cancel this appointment
    const isClient = appointment.client_id === userId;
    const isProvider = appointment.provider_user_id === userId;

    if (!isClient && !isProvider) {
      throw new ValidationError('You are not authorized to cancel this appointment');
    }

    if (appointment.status === AppointmentStatus.CANCELLED) {
      throw new ValidationError('Appointment is already cancelled');
    }

    // Check cancellation policy
    const startTime = new Date(appointment.start_time);
    const now = new Date();
    const hoursUntilAppointment = (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (hoursUntilAppointment < appointment.cancellation_hours && isClient) {
      throw new ValidationError(
        `Appointments must be cancelled at least ${appointment.cancellation_hours} hours in advance`
      );
    }

    // Update appointment status
    await this.env.DB.prepare(`
      UPDATE appointments
      SET status = 'CANCELLED',
          cancellation_reason = ?,
          cancelled_at = datetime('now'),
          cancelled_by = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).bind(reason || null, userId, appointmentId).run();

    // Handle refund if payment exists
    if (appointment.requires_payment) {
      const payment = await this.env.DB.prepare(`
        SELECT * FROM payments
        WHERE appointment_id = ? AND status = 'COMPLETED'
      `).bind(appointmentId).first<any>();

      if (payment) {
        // Process refund through Stripe
        await this.processRefund(payment.stripe_charge_id, payment.amount);

        // Update payment status
        await this.env.DB.prepare(`
          UPDATE payments
          SET status = 'REFUNDED',
              refund_amount = amount,
              refunded_at = datetime('now'),
              updated_at = datetime('now')
          WHERE id = ?
        `).bind(payment.id).run();
      }
    }

    // Release the time slot lock in Durable Object
    const durableObjectId = this.env.BOOKING_COORDINATOR.idFromName(appointment.provider_id);
    const durableObject = this.env.BOOKING_COORDINATOR.get(durableObjectId);

    await durableObject.fetch(
      new Request('https://do/release-lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startTime: appointment.start_time,
          endTime: appointment.end_time,
          sessionId: 'cancel-' + appointmentId
        })
      })
    );

    // Queue cancellation notifications
    await this.env.NOTIFICATION_QUEUE.send({
      type: 'appointment_cancelled',
      appointmentId,
      cancelledBy: isClient ? 'client' : 'provider',
      reason
    });

    return { success: true };
  }

  /**
   * Reschedule an appointment
   */
  async rescheduleAppointment(
    userId: string,
    appointmentId: string,
    newStartTime: string,
    newEndTime: string,
    reason?: string
  ) {
    // Get existing appointment
    const appointment = await this.env.DB.prepare(`
      SELECT a.*, s.*, p.user_id as provider_user_id
      FROM appointments a
      JOIN services s ON a.service_id = s.id
      JOIN providers p ON a.provider_id = p.id
      WHERE a.id = ?
    `).bind(appointmentId).first<any>();

    if (!appointment) {
      throw new NotFoundError('Appointment');
    }

    // Check if user can reschedule
    const isClient = appointment.client_id === userId;
    const isProvider = appointment.provider_user_id === userId;

    if (!isClient && !isProvider) {
      throw new ValidationError('You are not authorized to reschedule this appointment');
    }

    // Cancel the existing appointment
    await this.cancelBooking(userId, appointmentId, reason || 'Rescheduled');

    // Create new booking
    const newBooking = await this.createBooking(appointment.client_id, {
      providerId: appointment.provider_id,
      serviceId: appointment.service_id,
      startTime: newStartTime,
      endTime: newEndTime,
      timezone: appointment.timezone,
      notes: appointment.notes
    });

    // Queue rescheduling notifications
    await this.env.NOTIFICATION_QUEUE.send({
      type: 'appointment_rescheduled',
      oldAppointmentId: appointmentId,
      newAppointmentId: newBooking.appointment.id,
      rescheduledBy: isClient ? 'client' : 'provider'
    });

    return newBooking;
  }

  /**
   * Get user's appointments
   */
  async getUserAppointments(userId: string, role: string, options: {
    status?: AppointmentStatus;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const page = options.page || 1;
    const limit = options.limit || 20;
    const offset = (page - 1) * limit;

    let query = `
      SELECT
        a.*,
        p.display_name as provider_name,
        p.avatar_url as provider_avatar,
        u.first_name as client_first_name,
        u.last_name as client_last_name,
        s.name as service_name,
        s.duration_minutes,
        s.price,
        pay.status as payment_status
      FROM appointments a
      JOIN providers p ON a.provider_id = p.id
      JOIN users u ON a.client_id = u.id
      JOIN services s ON a.service_id = s.id
      LEFT JOIN payments pay ON pay.appointment_id = a.id
      WHERE 1=1
    `;

    const params: any[] = [];

    // Filter by user role
    if (role === 'provider') {
      const provider = await this.env.DB.prepare(`
        SELECT id FROM providers WHERE user_id = ?
      `).bind(userId).first<any>();

      if (provider) {
        query += ' AND a.provider_id = ?';
        params.push(provider.id);
      }
    } else {
      query += ' AND a.client_id = ?';
      params.push(userId);
    }

    // Filter by status
    if (options.status) {
      query += ' AND a.status = ?';
      params.push(options.status);
    }

    // Filter by date range
    if (options.startDate) {
      query += ' AND a.start_time >= ?';
      params.push(options.startDate);
    }

    if (options.endDate) {
      query += ' AND a.end_time <= ?';
      params.push(options.endDate);
    }

    // Count total records
    const countQuery = query.replace(
      'SELECT a.*, p.display_name as provider_name, p.avatar_url as provider_avatar, u.first_name as client_first_name, u.last_name as client_last_name, s.name as service_name, s.duration_minutes, s.price, pay.status as payment_status',
      'SELECT COUNT(*) as total'
    );

    const countResult = await this.env.DB.prepare(countQuery).bind(...params).first<{ total: number }>();
    const total = countResult?.total || 0;

    // Get paginated results
    query += ' ORDER BY a.start_time DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const appointments = await this.env.DB.prepare(query).bind(...params).all();

    return {
      items: appointments.results || [],
      total,
      page,
      pageSize: limit,
      totalPages: Math.ceil(total / limit)
    };
  }

  /**
   * Create payment intent with Stripe
   */
  private async createPaymentIntent(params: {
    appointmentId: string;
    amount: number;
    currency: string;
    paymentMethodId: string;
    customerId: string;
  }) {
    const response = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        amount: String(params.amount),
        currency: params.currency,
        payment_method: params.paymentMethodId,
        customer: params.customerId,
        metadata: JSON.stringify({
          appointment_id: params.appointmentId
        }),
        confirm: 'false',
        capture_method: 'automatic'
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Stripe error: ${error.error?.message || 'Payment failed'}`);
    }

    return await response.json();
  }

  /**
   * Process refund through Stripe
   */
  private async processRefund(chargeId: string, amount: number) {
    const response = await fetch('https://api.stripe.com/v1/refunds', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        charge: chargeId,
        amount: String(Math.round(amount * 100)) // Convert to cents
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Refund failed: ${error.error?.message || 'Unknown error'}`);
    }

    return await response.json();
  }
}