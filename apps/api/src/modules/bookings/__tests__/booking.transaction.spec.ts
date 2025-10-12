import { Test, TestingModule } from '@nestjs/testing';
import { BookingTransaction, CreateBookingDto, CancelBookingDto } from '../booking.transaction';
import { MockPrismaService } from '../../../test/mocks/prisma.mock';
import {
  MockPaymentsService,
  MockNotificationsService,
  MockAvailabilityCalculator,
} from '../../../test/mocks/services.mock';
import {
  createTestUser,
  createTestProvider,
  createTestService,
  createTestAppointment,
  createTestPayment,
  createTestProviderService,
} from '../../../test/factories/user.factory';
import {
  createFutureDate,
  createPastDate,
  createTimeRange,
  mockSetImmediate,
  suppressConsoleError,
  restoreConsole,
  expectError,
} from '../../../test/setup/test-utils';
import { ConflictException, BadRequestException } from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { addDays, addHours, addMinutes } from 'date-fns';

describe('BookingTransaction', () => {
  let bookingTransaction: BookingTransaction;
  let prisma: MockPrismaService;
  let paymentsService: MockPaymentsService;
  let notificationsService: MockNotificationsService;
  let availabilityCalculator: MockAvailabilityCalculator;
  let setImmediateSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(async () => {
    // Create mock services
    prisma = new MockPrismaService();
    paymentsService = new MockPaymentsService();
    notificationsService = new MockNotificationsService();
    availabilityCalculator = new MockAvailabilityCalculator();

    // Create testing module
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingTransaction,
        { provide: 'PrismaService', useValue: prisma },
        { provide: 'PaymentsService', useValue: paymentsService },
        { provide: 'NotificationsService', useValue: notificationsService },
        { provide: 'AvailabilityCalculator', useValue: availabilityCalculator },
      ],
    }).compile();

    bookingTransaction = new BookingTransaction(
      prisma as any,
      paymentsService as any,
      notificationsService as any,
      availabilityCalculator as any,
    );

    // Mock setImmediate to execute immediately
    setImmediateSpy = mockSetImmediate();

    // Suppress console errors for cleaner test output
    consoleErrorSpy = suppressConsoleError();
  });

  afterEach(() => {
    prisma.resetMocks();
    paymentsService.resetMocks();
    notificationsService.resetMocks();
    availabilityCalculator.resetMocks();
    setImmediateSpy.mockRestore();
    restoreConsole(consoleErrorSpy);
  });

  describe('createBooking', () => {
    describe('Happy Path', () => {
      it('should successfully create a booking without payment', async () => {
        // Arrange
        const provider = createTestProvider();
        const client = createTestUser();
        const service = createTestService({
          requiresPayment: false,
          minAdvanceHours: 1,
          maxAdvanceDays: 60,
        });
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: client.id,
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
          notes: 'Test booking',
        };

        const expectedAppointment = createTestAppointment({
          ...dto,
          status: AppointmentStatus.SCHEDULED,
          provider: { ...provider, user: client },
          client,
          service,
        });

        // Mock Prisma calls
        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: client,
        });

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null), // No conflicts
              findMany: jest.fn().mockResolvedValue([]), // No existing appointments
              create: jest.fn().mockResolvedValue(expectedAppointment),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
            payment: {
              create: jest.fn(),
            },
          };
          return await callback(tx);
        });

        availabilityCalculator.mockSlotAvailable(true);
        notificationsService.mockSuccessfulNotifications();

        // Act
        const result = await bookingTransaction.createBooking(dto);

        // Assert
        expect(result.appointment).toBeDefined();
        expect(result.appointment.status).toBe(AppointmentStatus.SCHEDULED);
        expect(result.appointment.providerId).toBe(provider.id);
        expect(result.appointment.clientId).toBe(client.id);
        expect(result.paymentIntent).toBeNull();
        expect(notificationsService.scheduleAppointmentNotifications).toHaveBeenCalledWith(
          expectedAppointment,
        );
      });

      it('should successfully create a booking with payment', async () => {
        // Arrange
        const provider = createTestProvider();
        const client = createTestUser();
        const service = createTestService({
          requiresPayment: true,
          price: 150,
          minAdvanceHours: 1,
          maxAdvanceDays: 60,
        });
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: client.id,
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
          paymentMethodId: 'pm_test_123',
        };

        const expectedAppointment = createTestAppointment({
          ...dto,
          provider: { ...provider, user: client },
          client,
          service,
        });

        const paymentIntent = paymentsService.mockSuccessfulPaymentIntent();

        // Mock Prisma calls
        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: client,
        });

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null),
              findMany: jest.fn().mockResolvedValue([]),
              create: jest.fn().mockResolvedValue(expectedAppointment),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
            payment: {
              create: jest.fn().mockResolvedValue(createTestPayment()),
            },
          };
          return await callback(tx);
        });

        availabilityCalculator.mockSlotAvailable(true);
        notificationsService.mockSuccessfulNotifications();

        // Act
        const result = await bookingTransaction.createBooking(dto);

        // Assert
        expect(result.appointment).toBeDefined();
        expect(result.paymentIntent).toBe(paymentIntent.client_secret);
        expect(paymentsService.createPaymentIntent).toHaveBeenCalledWith({
          appointmentId: expectedAppointment.id,
          amount: 150,
          currency: 'USD',
          paymentMethodId: dto.paymentMethodId,
          customerId: client.id,
        });
      });

      it('should use custom provider price when available', async () => {
        // Arrange
        const provider = createTestProvider();
        const client = createTestUser();
        const service = createTestService({
          requiresPayment: true,
          price: 100,
        });
        const customPrice = 200;
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
          customPrice,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: client.id,
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
          paymentMethodId: 'pm_test_123',
        };

        const expectedAppointment = createTestAppointment({
          ...dto,
          provider: { ...provider, user: client },
          client,
          service,
        });

        paymentsService.mockSuccessfulPaymentIntent();

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: client,
        });

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null),
              findMany: jest.fn().mockResolvedValue([]),
              create: jest.fn().mockResolvedValue(expectedAppointment),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
            payment: {
              create: jest.fn().mockResolvedValue(createTestPayment()),
            },
          };
          return await callback(tx);
        });

        availabilityCalculator.mockSlotAvailable(true);
        notificationsService.mockSuccessfulNotifications();

        // Act
        await bookingTransaction.createBooking(dto);

        // Assert
        expect(paymentsService.createPaymentIntent).toHaveBeenCalledWith(
          expect.objectContaining({
            amount: customPrice,
          }),
        );
      });
    });

    describe('Validation Errors', () => {
      it('should reject bookings in the past', async () => {
        // Arrange
        const pastDate = createPastDate(1);
        const dto: CreateBookingDto = {
          providerId: 'provider_123',
          serviceId: 'service_123',
          clientId: 'client_123',
          startTime: pastDate,
          endTime: addHours(pastDate, 1),
          timezone: 'America/New_York',
        };

        // Act & Assert
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          BadRequestException,
        );
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          'Cannot book appointments in the past',
        );
      });

      it('should reject booking with invalid service', async () => {
        // Arrange
        const timeRange = createTimeRange(2, 1);
        const dto: CreateBookingDto = {
          providerId: 'provider_123',
          serviceId: 'invalid_service',
          clientId: 'client_123',
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
        };

        prisma.service.findUnique = jest.fn().mockResolvedValue(null);
        prisma.provider.findUnique = jest.fn().mockResolvedValue(createTestProvider());

        // Act & Assert
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          BadRequestException,
        );
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          'Invalid service or provider',
        );
      });

      it('should reject booking with inactive provider', async () => {
        // Arrange
        const service = createTestService();
        const provider = createTestProvider({ isActive: false });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: 'client_123',
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
        };

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [{ providerId: provider.id, serviceId: service.id }],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue(provider);

        // Act & Assert
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          BadRequestException,
        );
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          'Provider not available',
        );
      });

      it('should reject booking that is too soon (minAdvanceHours)', async () => {
        // Arrange
        const service = createTestService({
          minAdvanceHours: 24,
          maxAdvanceDays: 60,
        });
        const provider = createTestProvider();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });

        // Try to book just 2 hours from now (less than required 24 hours)
        const tooSoonDate = addHours(new Date(), 2);
        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: 'client_123',
          startTime: tooSoonDate,
          endTime: addHours(tooSoonDate, 1),
          timezone: 'America/New_York',
        };

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: createTestUser(),
        });

        // Act & Assert
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          BadRequestException,
        );
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          'Bookings must be made at least 24 hours in advance',
        );
      });

      it('should reject booking that is too far in the future (maxAdvanceDays)', async () => {
        // Arrange
        const service = createTestService({
          minAdvanceHours: 1,
          maxAdvanceDays: 30,
        });
        const provider = createTestProvider();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });

        // Try to book 60 days from now (more than allowed 30 days)
        const tooFarDate = addDays(new Date(), 60);
        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: 'client_123',
          startTime: tooFarDate,
          endTime: addHours(tooFarDate, 1),
          timezone: 'America/New_York',
        };

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: createTestUser(),
        });

        // Act & Assert
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          BadRequestException,
        );
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          'Bookings cannot be made more than 30 days in advance',
        );
      });
    });

    describe('Conflict Detection', () => {
      it('should reject booking when time slot has a conflict', async () => {
        // Arrange
        const service = createTestService();
        const provider = createTestProvider();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: 'client_123',
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
        };

        const existingAppointment = createTestAppointment({
          providerId: provider.id,
          startTime: timeRange.start,
          endTime: timeRange.end,
          status: AppointmentStatus.CONFIRMED,
        });

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: createTestUser(),
        });

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(existingAppointment), // Conflict found
              findMany: jest.fn().mockResolvedValue([]),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
          };
          return await callback(tx);
        });

        // Act & Assert
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          ConflictException,
        );
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          'Time slot is not available',
        );
      });

      it('should reject booking when availability calculator marks slot as unavailable', async () => {
        // Arrange
        const service = createTestService();
        const provider = createTestProvider();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: 'client_123',
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
        };

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: createTestUser(),
        });

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null), // No direct conflicts
              findMany: jest.fn().mockResolvedValue([]),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
          };
          return await callback(tx);
        });

        // Mark slot as unavailable (e.g., due to buffer times or rules)
        availabilityCalculator.mockSlotAvailable(false);

        // Act & Assert
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          ConflictException,
        );
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow(
          'Selected time slot is not available',
        );
      });

      it('should allow booking adjacent to cancelled appointment', async () => {
        // Arrange
        const service = createTestService();
        const provider = createTestProvider();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: 'client_123',
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
        };

        const expectedAppointment = createTestAppointment({
          ...dto,
          provider: { ...provider, user: createTestUser() },
          client: createTestUser(),
          service,
        });

        // Cancelled appointment at the same time (should not conflict)
        const cancelledAppointment = createTestAppointment({
          providerId: provider.id,
          startTime: timeRange.start,
          endTime: timeRange.end,
          status: AppointmentStatus.CANCELLED,
        });

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: createTestUser(),
        });

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null), // No conflicts (cancelled excluded)
              findMany: jest.fn().mockResolvedValue([cancelledAppointment]),
              create: jest.fn().mockResolvedValue(expectedAppointment),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
            payment: {
              create: jest.fn(),
            },
          };
          return await callback(tx);
        });

        availabilityCalculator.mockSlotAvailable(true);
        notificationsService.mockSuccessfulNotifications();

        // Act
        const result = await bookingTransaction.createBooking(dto);

        // Assert
        expect(result.appointment).toBeDefined();
        expect(result.appointment.status).toBe(AppointmentStatus.SCHEDULED);
      });
    });

    describe('Transaction Safety', () => {
      it('should use Serializable isolation level', async () => {
        // Arrange
        const service = createTestService();
        const provider = createTestProvider();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: 'client_123',
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
        };

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: createTestUser(),
        });

        prisma.$transaction.mockImplementation(async (callback: any, options: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null),
              findMany: jest.fn().mockResolvedValue([]),
              create: jest.fn().mockResolvedValue(createTestAppointment()),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
            payment: {
              create: jest.fn(),
            },
          };
          // Verify isolation level is Serializable
          expect(options.isolationLevel).toBe(Prisma.TransactionIsolationLevel.Serializable);
          return await callback(tx);
        });

        availabilityCalculator.mockSlotAvailable(true);
        notificationsService.mockSuccessfulNotifications();

        // Act
        await bookingTransaction.createBooking(dto);

        // Assert
        expect(prisma.$transaction).toHaveBeenCalled();
      });

      it('should rollback transaction if payment fails', async () => {
        // Arrange
        const service = createTestService({
          requiresPayment: true,
        });
        const provider = createTestProvider();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: 'client_123',
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
          paymentMethodId: 'pm_test_123',
        };

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: createTestUser(),
        });

        // Mock payment failure
        paymentsService.mockFailedPayment(new Error('Payment declined'));

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null),
              findMany: jest.fn().mockResolvedValue([]),
              create: jest.fn().mockResolvedValue(createTestAppointment()),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
            payment: {
              create: jest.fn(),
            },
          };
          return await callback(tx);
        });

        availabilityCalculator.mockSlotAvailable(true);

        // Act & Assert
        await expect(bookingTransaction.createBooking(dto)).rejects.toThrow('Payment declined');
      });
    });

    describe('Notification Handling', () => {
      it('should schedule notifications after successful booking', async () => {
        // Arrange
        const provider = createTestProvider();
        const client = createTestUser();
        const service = createTestService();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: client.id,
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
        };

        const expectedAppointment = createTestAppointment({
          ...dto,
          provider: { ...provider, user: client },
          client,
          service,
        });

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: client,
        });

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null),
              findMany: jest.fn().mockResolvedValue([]),
              create: jest.fn().mockResolvedValue(expectedAppointment),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
            payment: {
              create: jest.fn(),
            },
          };
          return await callback(tx);
        });

        availabilityCalculator.mockSlotAvailable(true);
        notificationsService.mockSuccessfulNotifications();

        // Act
        await bookingTransaction.createBooking(dto);

        // Assert
        expect(notificationsService.scheduleAppointmentNotifications).toHaveBeenCalledWith(
          expectedAppointment,
        );
      });

      it('should not fail booking if notification scheduling fails', async () => {
        // Arrange
        const provider = createTestProvider();
        const client = createTestUser();
        const service = createTestService();
        const providerService = createTestProviderService({
          providerId: provider.id,
          serviceId: service.id,
        });
        const timeRange = createTimeRange(2, 1);

        const dto: CreateBookingDto = {
          providerId: provider.id,
          serviceId: service.id,
          clientId: client.id,
          startTime: timeRange.start,
          endTime: timeRange.end,
          timezone: 'America/New_York',
        };

        const expectedAppointment = createTestAppointment({
          ...dto,
          provider: { ...provider, user: client },
          client,
          service,
        });

        prisma.service.findUnique = jest.fn().mockResolvedValue({
          ...service,
          providers: [providerService],
        });
        prisma.provider.findUnique = jest.fn().mockResolvedValue({
          ...provider,
          user: client,
        });

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findFirst: jest.fn().mockResolvedValue(null),
              findMany: jest.fn().mockResolvedValue([]),
              create: jest.fn().mockResolvedValue(expectedAppointment),
            },
            availabilityRule: {
              findMany: jest.fn().mockResolvedValue([]),
            },
            payment: {
              create: jest.fn(),
            },
          };
          return await callback(tx);
        });

        availabilityCalculator.mockSlotAvailable(true);

        // Mock notification failure
        notificationsService.mockFailedNotification(new Error('Email service down'));

        // Act
        const result = await bookingTransaction.createBooking(dto);

        // Assert - booking should still succeed
        expect(result.appointment).toBeDefined();
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          'Failed to schedule notifications:',
          expect.any(Error),
        );
      });
    });
  });

  describe('cancelBooking', () => {
    describe('Happy Path', () => {
      it('should successfully cancel a booking without payment', async () => {
        // Arrange
        const appointment = createTestAppointment({
          status: AppointmentStatus.CONFIRMED,
          startTime: addDays(new Date(), 5), // 5 days from now
        });
        const service = createTestService({
          cancellationHours: 24,
        });

        const dto: CancelBookingDto = {
          appointmentId: appointment.id,
          reason: 'Schedule conflict',
          cancelledBy: appointment.clientId,
        };

        const updatedAppointment = {
          ...appointment,
          status: AppointmentStatus.CANCELLED,
          cancellationReason: dto.reason,
          cancelledAt: new Date(),
          cancelledBy: dto.cancelledBy,
          provider: { user: createTestUser() },
          client: createTestUser(),
          service,
        };

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findUnique: jest.fn().mockResolvedValue({
                ...appointment,
                service,
                payment: null,
              }),
              update: jest.fn().mockResolvedValue(updatedAppointment),
            },
            payment: {
              update: jest.fn(),
            },
          };
          return await callback(tx);
        });

        notificationsService.mockSuccessfulNotifications();

        // Act
        const result = await bookingTransaction.cancelBooking(dto);

        // Assert
        expect(result.status).toBe(AppointmentStatus.CANCELLED);
        expect(result.cancellationReason).toBe(dto.reason);
        expect(result.cancelledBy).toBe(dto.cancelledBy);
        expect(paymentsService.refundPayment).not.toHaveBeenCalled();
        expect(notificationsService.sendCancellationNotification).toHaveBeenCalledWith(
          updatedAppointment,
        );
      });

      it('should successfully cancel a booking with refund', async () => {
        // Arrange
        const appointment = createTestAppointment({
          status: AppointmentStatus.CONFIRMED,
          startTime: addDays(new Date(), 5),
        });
        const service = createTestService({
          cancellationHours: 24,
        });
        const payment = createTestPayment({
          appointmentId: appointment.id,
          status: 'COMPLETED',
        });

        const dto: CancelBookingDto = {
          appointmentId: appointment.id,
          reason: 'Emergency',
          cancelledBy: appointment.clientId,
        };

        const updatedAppointment = {
          ...appointment,
          status: AppointmentStatus.CANCELLED,
          provider: { user: createTestUser() },
          client: createTestUser(),
          service,
        };

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findUnique: jest.fn().mockResolvedValue({
                ...appointment,
                service,
                payment,
              }),
              update: jest.fn().mockResolvedValue(updatedAppointment),
            },
            payment: {
              update: jest.fn().mockResolvedValue({
                ...payment,
                status: 'REFUNDED',
              }),
            },
          };
          return await callback(tx);
        });

        paymentsService.mockSuccessfulRefund();
        notificationsService.mockSuccessfulNotifications();

        // Act
        const result = await bookingTransaction.cancelBooking(dto);

        // Assert
        expect(result.status).toBe(AppointmentStatus.CANCELLED);
        expect(paymentsService.refundPayment).toHaveBeenCalledWith(payment.id);
        expect(notificationsService.sendCancellationNotification).toHaveBeenCalled();
      });
    });

    describe('Validation Errors', () => {
      it('should reject cancellation of non-existent appointment', async () => {
        // Arrange
        const dto: CancelBookingDto = {
          appointmentId: 'non_existent_id',
          cancelledBy: 'user_123',
        };

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findUnique: jest.fn().mockResolvedValue(null),
            },
          };
          return await callback(tx);
        });

        // Act & Assert
        await expect(bookingTransaction.cancelBooking(dto)).rejects.toThrow(
          BadRequestException,
        );
        await expect(bookingTransaction.cancelBooking(dto)).rejects.toThrow(
          'Appointment not found',
        );
      });

      it('should reject cancellation of already cancelled appointment', async () => {
        // Arrange
        const appointment = createTestAppointment({
          status: AppointmentStatus.CANCELLED,
        });

        const dto: CancelBookingDto = {
          appointmentId: appointment.id,
          cancelledBy: appointment.clientId,
        };

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findUnique: jest.fn().mockResolvedValue({
                ...appointment,
                service: createTestService(),
                payment: null,
              }),
            },
          };
          return await callback(tx);
        });

        // Act & Assert
        await expect(bookingTransaction.cancelBooking(dto)).rejects.toThrow(
          BadRequestException,
        );
        await expect(bookingTransaction.cancelBooking(dto)).rejects.toThrow(
          'Appointment is already cancelled',
        );
      });

      it('should reject cancellation within cancellation window', async () => {
        // Arrange
        const appointment = createTestAppointment({
          status: AppointmentStatus.CONFIRMED,
          startTime: addHours(new Date(), 12), // 12 hours from now
        });
        const service = createTestService({
          cancellationHours: 24, // Requires 24 hours notice
        });

        const dto: CancelBookingDto = {
          appointmentId: appointment.id,
          cancelledBy: appointment.clientId,
        };

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findUnique: jest.fn().mockResolvedValue({
                ...appointment,
                service,
                payment: null,
              }),
            },
          };
          return await callback(tx);
        });

        // Act & Assert
        await expect(bookingTransaction.cancelBooking(dto)).rejects.toThrow(
          BadRequestException,
        );
        await expect(bookingTransaction.cancelBooking(dto)).rejects.toThrow(
          'Appointments must be cancelled at least 24 hours in advance',
        );
      });
    });

    describe('Refund Handling', () => {
      it('should not attempt refund for pending payment', async () => {
        // Arrange
        const appointment = createTestAppointment({
          status: AppointmentStatus.CONFIRMED,
          startTime: addDays(new Date(), 5),
        });
        const service = createTestService({
          cancellationHours: 24,
        });
        const payment = createTestPayment({
          appointmentId: appointment.id,
          status: 'PENDING',
        });

        const dto: CancelBookingDto = {
          appointmentId: appointment.id,
          cancelledBy: appointment.clientId,
        };

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findUnique: jest.fn().mockResolvedValue({
                ...appointment,
                service,
                payment,
              }),
              update: jest.fn().mockResolvedValue({
                ...appointment,
                status: AppointmentStatus.CANCELLED,
                provider: { user: createTestUser() },
                client: createTestUser(),
                service,
              }),
            },
            payment: {
              update: jest.fn(),
            },
          };
          return await callback(tx);
        });

        notificationsService.mockSuccessfulNotifications();

        // Act
        await bookingTransaction.cancelBooking(dto);

        // Assert
        expect(paymentsService.refundPayment).not.toHaveBeenCalled();
      });
    });

    describe('Notification Handling', () => {
      it('should not fail cancellation if notification fails', async () => {
        // Arrange
        const appointment = createTestAppointment({
          status: AppointmentStatus.CONFIRMED,
          startTime: addDays(new Date(), 5),
        });
        const service = createTestService({
          cancellationHours: 24,
        });

        const dto: CancelBookingDto = {
          appointmentId: appointment.id,
          cancelledBy: appointment.clientId,
        };

        const updatedAppointment = {
          ...appointment,
          status: AppointmentStatus.CANCELLED,
          provider: { user: createTestUser() },
          client: createTestUser(),
          service,
        };

        prisma.$transaction.mockImplementation(async (callback: any) => {
          const tx = {
            appointment: {
              findUnique: jest.fn().mockResolvedValue({
                ...appointment,
                service,
                payment: null,
              }),
              update: jest.fn().mockResolvedValue(updatedAppointment),
            },
          };
          return await callback(tx);
        });

        // Mock notification failure
        notificationsService.mockFailedNotification(new Error('Email service down'));

        // Act
        const result = await bookingTransaction.cancelBooking(dto);

        // Assert - cancellation should still succeed
        expect(result.status).toBe(AppointmentStatus.CANCELLED);
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          'Failed to send cancellation notification:',
          expect.any(Error),
        );
      });
    });
  });

  describe('confirmAppointment', () => {
    it('should successfully confirm an appointment', async () => {
      // Arrange
      const appointment = createTestAppointment({
        status: AppointmentStatus.SCHEDULED,
      });
      const confirmedAppointment = {
        ...appointment,
        status: AppointmentStatus.CONFIRMED,
        provider: { user: createTestUser() },
        client: createTestUser(),
        service: createTestService(),
      };

      prisma.appointment.update = jest.fn().mockResolvedValue(confirmedAppointment);

      // Act
      const result = await bookingTransaction.confirmAppointment(appointment.id);

      // Assert
      expect(result.status).toBe(AppointmentStatus.CONFIRMED);
      expect(prisma.appointment.update).toHaveBeenCalledWith({
        where: { id: appointment.id },
        data: { status: AppointmentStatus.CONFIRMED },
        include: {
          provider: { include: { user: true } },
          client: true,
          service: true,
        },
      });
    });
  });

  describe('completeAppointment', () => {
    it('should successfully mark appointment as completed', async () => {
      // Arrange
      const pastAppointment = createTestAppointment({
        status: AppointmentStatus.CONFIRMED,
        startTime: createPastDate(1, 10, 0),
        endTime: createPastDate(1, 11, 0),
      });

      prisma.appointment.findUnique = jest.fn().mockResolvedValue(pastAppointment);
      prisma.appointment.update = jest.fn().mockResolvedValue({
        ...pastAppointment,
        status: AppointmentStatus.COMPLETED,
      });

      // Act
      const result = await bookingTransaction.completeAppointment(pastAppointment.id);

      // Assert
      expect(result.status).toBe(AppointmentStatus.COMPLETED);
    });

    it('should reject completion of non-existent appointment', async () => {
      // Arrange
      prisma.appointment.findUnique = jest.fn().mockResolvedValue(null);

      // Act & Assert
      await expect(
        bookingTransaction.completeAppointment('non_existent_id'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        bookingTransaction.completeAppointment('non_existent_id'),
      ).rejects.toThrow('Appointment not found');
    });

    it('should reject completion of future appointment', async () => {
      // Arrange
      const futureAppointment = createTestAppointment({
        status: AppointmentStatus.CONFIRMED,
        startTime: createFutureDate(1, 10, 0),
        endTime: createFutureDate(1, 11, 0),
      });

      prisma.appointment.findUnique = jest.fn().mockResolvedValue(futureAppointment);

      // Act & Assert
      await expect(
        bookingTransaction.completeAppointment(futureAppointment.id),
      ).rejects.toThrow(BadRequestException);
      await expect(
        bookingTransaction.completeAppointment(futureAppointment.id),
      ).rejects.toThrow('Cannot complete future appointments');
    });
  });

  describe('markNoShow', () => {
    it('should successfully mark appointment as no-show', async () => {
      // Arrange
      const pastAppointment = createTestAppointment({
        status: AppointmentStatus.CONFIRMED,
        startTime: createPastDate(1, 10, 0),
        endTime: createPastDate(1, 11, 0),
      });

      prisma.appointment.findUnique = jest.fn().mockResolvedValue(pastAppointment);
      prisma.appointment.update = jest.fn().mockResolvedValue({
        ...pastAppointment,
        status: AppointmentStatus.NO_SHOW,
      });

      // Act
      const result = await bookingTransaction.markNoShow(pastAppointment.id);

      // Assert
      expect(result.status).toBe(AppointmentStatus.NO_SHOW);
    });

    it('should reject marking non-existent appointment as no-show', async () => {
      // Arrange
      prisma.appointment.findUnique = jest.fn().mockResolvedValue(null);

      // Act & Assert
      await expect(bookingTransaction.markNoShow('non_existent_id')).rejects.toThrow(
        BadRequestException,
      );
      await expect(bookingTransaction.markNoShow('non_existent_id')).rejects.toThrow(
        'Appointment not found',
      );
    });

    it('should reject marking future appointment as no-show', async () => {
      // Arrange
      const futureAppointment = createTestAppointment({
        status: AppointmentStatus.CONFIRMED,
        startTime: createFutureDate(1, 10, 0),
        endTime: createFutureDate(1, 11, 0),
      });

      prisma.appointment.findUnique = jest.fn().mockResolvedValue(futureAppointment);

      // Act & Assert
      await expect(bookingTransaction.markNoShow(futureAppointment.id)).rejects.toThrow(
        BadRequestException,
      );
      await expect(bookingTransaction.markNoShow(futureAppointment.id)).rejects.toThrow(
        'Cannot mark future appointments as no-show',
      );
    });
  });
});
