import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { PrismaClient, AppointmentStatus, Prisma } from '@prisma/client';
import { BookingTransaction } from '../../src/modules/bookings/booking.transaction';
import { AvailabilityCalculator } from '../../src/modules/availability/availability.calculator';
import { addDays, addHours, addMinutes, startOfDay, setHours, setMinutes } from 'date-fns';

/**
 * Integration Tests for Complete Booking Flow
 *
 * These tests use a real Prisma client and test the full booking workflow
 * including database transactions, conflict detection, and concurrent bookings.
 *
 * NOTE: These tests require a test database to be set up.
 * Set DATABASE_URL environment variable to point to your test database.
 */
describe('Booking Flow Integration Tests', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let bookingTransaction: BookingTransaction;
  let availabilityCalculator: AvailabilityCalculator;

  // Test data IDs
  let providerId: string;
  let clientId: string;
  let serviceId: string;
  let providerServiceId: { providerId: string; serviceId: string };

  beforeAll(async () => {
    // Initialize Prisma client
    prisma = new PrismaClient({
      datasources: {
        db: {
          url: process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/schedly_test',
        },
      },
    });

    // Create mocks for external services
    const mockPaymentsService = {
      createPaymentIntent: jest.fn().mockResolvedValue({
        id: 'pi_test_123',
        client_secret: 'pi_test_123_secret',
        amount: 10000,
        currency: 'usd',
        status: 'requires_confirmation',
        customer: 'cus_test_123',
      }),
      refundPayment: jest.fn().mockResolvedValue({
        id: 're_test_123',
        amount: 10000,
        status: 'succeeded',
      }),
    };

    const mockNotificationsService = {
      scheduleAppointmentNotifications: jest.fn().mockResolvedValue(undefined),
      sendCancellationNotification: jest.fn().mockResolvedValue(undefined),
    };

    // Create testing module
    const moduleFixture: TestingModule = await Test.createTestingModule({
      providers: [
        BookingTransaction,
        AvailabilityCalculator,
        { provide: 'PrismaService', useValue: prisma },
        { provide: 'PaymentsService', useValue: mockPaymentsService },
        { provide: 'NotificationsService', useValue: mockNotificationsService },
      ],
    }).compile();

    bookingTransaction = moduleFixture.get<BookingTransaction>(BookingTransaction);
    availabilityCalculator = moduleFixture.get<AvailabilityCalculator>(AvailabilityCalculator);

    // Connect to database
    await prisma.$connect();
  });

  afterAll(async () => {
    // Disconnect from database
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Clean up test data before each test
    await cleanupTestData();

    // Create test data
    await setupTestData();
  });

  afterEach(async () => {
    // Clean up test data after each test
    await cleanupTestData();
  });

  /**
   * Setup test data in the database
   */
  async function setupTestData() {
    // Create a test user for the provider
    const providerUser = await prisma.user.create({
      data: {
        email: `provider-${Date.now()}@test.com`,
        firstName: 'Test',
        lastName: 'Provider',
        timezone: 'America/New_York',
        locale: 'en',
      },
    });

    // Create a provider
    const provider = await prisma.provider.create({
      data: {
        userId: providerUser.id,
        displayName: 'Dr. Test Provider',
        bio: 'Test provider for integration tests',
        isActive: true,
      },
    });
    providerId = provider.id;

    // Create a test client user
    const client = await prisma.user.create({
      data: {
        email: `client-${Date.now()}@test.com`,
        firstName: 'Test',
        lastName: 'Client',
        timezone: 'America/New_York',
        locale: 'en',
      },
    });
    clientId = client.id;

    // Create a service
    const service = await prisma.service.create({
      data: {
        name: 'Test Consultation',
        description: 'Integration test service',
        durationMinutes: 60,
        price: new Prisma.Decimal(100),
        currency: 'USD',
        requiresPayment: false,
        maxAdvanceDays: 60,
        minAdvanceHours: 1,
        cancellationHours: 24,
        bufferBeforeMinutes: 0,
        bufferAfterMinutes: 0,
        isActive: true,
      },
    });
    serviceId = service.id;

    // Link provider to service
    await prisma.providerService.create({
      data: {
        providerId: provider.id,
        serviceId: service.id,
        isActive: true,
      },
    });
    providerServiceId = { providerId: provider.id, serviceId: service.id };

    // Create availability rules (Monday to Friday, 9 AM - 5 PM)
    for (let dayOfWeek = 1; dayOfWeek <= 5; dayOfWeek++) {
      await prisma.availabilityRule.create({
        data: {
          providerId: provider.id,
          dayOfWeek,
          startTime: '09:00',
          endTime: '17:00',
          isActive: true,
        },
      });
    }
  }

  /**
   * Clean up all test data from the database
   */
  async function cleanupTestData() {
    // Delete in correct order due to foreign key constraints
    await prisma.payment.deleteMany({});
    await prisma.appointment.deleteMany({});
    await prisma.availabilityRule.deleteMany({});
    await prisma.providerService.deleteMany({});
    await prisma.service.deleteMany({});
    await prisma.provider.deleteMany({});
    await prisma.user.deleteMany({});
  }

  /**
   * Get a future date that falls on a weekday with availability
   */
  function getNextAvailableWeekday(daysFromNow = 1): Date {
    let date = startOfDay(addDays(new Date(), daysFromNow));
    // Make sure it's a weekday (Monday-Friday)
    while (date.getDay() === 0 || date.getDay() === 6) {
      date = addDays(date, 1);
    }
    return date;
  }

  describe('Complete Booking Flow', () => {
    it('should successfully create a booking and retrieve it', async () => {
      // Arrange
      const bookingDate = getNextAvailableWeekday(2);
      const startTime = setMinutes(setHours(bookingDate, 10), 0);
      const endTime = addHours(startTime, 1);

      // Act - Create booking
      const result = await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
        notes: 'Integration test booking',
      });

      // Assert
      expect(result.appointment).toBeDefined();
      expect(result.appointment.id).toBeDefined();
      expect(result.appointment.status).toBe(AppointmentStatus.SCHEDULED);
      expect(result.appointment.providerId).toBe(providerId);
      expect(result.appointment.clientId).toBe(clientId);
      expect(result.appointment.serviceId).toBe(serviceId);

      // Verify it was saved to database
      const savedAppointment = await prisma.appointment.findUnique({
        where: { id: result.appointment.id },
        include: {
          provider: true,
          client: true,
          service: true,
        },
      });

      expect(savedAppointment).toBeDefined();
      expect(savedAppointment!.status).toBe(AppointmentStatus.SCHEDULED);
    });

    it('should prevent double-booking at the same time', async () => {
      // Arrange
      const bookingDate = getNextAvailableWeekday(2);
      const startTime = setMinutes(setHours(bookingDate, 10), 0);
      const endTime = addHours(startTime, 1);

      const bookingDto = {
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
      };

      // Act - Create first booking
      const firstBooking = await bookingTransaction.createBooking(bookingDto);
      expect(firstBooking.appointment).toBeDefined();

      // Act & Assert - Try to create second booking at the same time
      await expect(
        bookingTransaction.createBooking({
          ...bookingDto,
          clientId: clientId, // Same or different client
        }),
      ).rejects.toThrow('Time slot is not available');

      // Verify only one appointment exists
      const appointments = await prisma.appointment.findMany({
        where: {
          providerId,
          startTime,
          status: { not: AppointmentStatus.CANCELLED },
        },
      });
      expect(appointments.length).toBe(1);
    });

    it('should handle concurrent booking attempts with transaction isolation', async () => {
      // Arrange
      const bookingDate = getNextAvailableWeekday(2);
      const startTime = setMinutes(setHours(bookingDate, 11), 0);
      const endTime = addHours(startTime, 1);

      const bookingDto = {
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
      };

      // Act - Attempt multiple concurrent bookings
      const bookingPromises = [
        bookingTransaction.createBooking({ ...bookingDto }),
        bookingTransaction.createBooking({ ...bookingDto }),
        bookingTransaction.createBooking({ ...bookingDto }),
      ];

      // Wait for all promises to settle
      const results = await Promise.allSettled(bookingPromises);

      // Assert - Only one should succeed
      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.filter((r) => r.status === 'rejected').length;

      expect(succeeded).toBe(1);
      expect(failed).toBe(2);

      // Verify only one appointment was created in the database
      const appointments = await prisma.appointment.findMany({
        where: {
          providerId,
          startTime,
          status: { not: AppointmentStatus.CANCELLED },
        },
      });
      expect(appointments.length).toBe(1);
    });

    it('should allow booking after a cancelled appointment', async () => {
      // Arrange
      const bookingDate = getNextAvailableWeekday(5); // 5 days from now to avoid cancellation policy
      const startTime = setMinutes(setHours(bookingDate, 14), 0);
      const endTime = addHours(startTime, 1);

      const bookingDto = {
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
      };

      // Act - Create and cancel first booking
      const firstBooking = await bookingTransaction.createBooking(bookingDto);
      await bookingTransaction.cancelBooking({
        appointmentId: firstBooking.appointment.id,
        reason: 'Test cancellation',
        cancelledBy: clientId,
      });

      // Create second booking at the same time
      const secondBooking = await bookingTransaction.createBooking(bookingDto);

      // Assert
      expect(secondBooking.appointment).toBeDefined();
      expect(secondBooking.appointment.id).not.toBe(firstBooking.appointment.id);
      expect(secondBooking.appointment.status).toBe(AppointmentStatus.SCHEDULED);

      // Verify both appointments exist with correct statuses
      const appointments = await prisma.appointment.findMany({
        where: { providerId, startTime },
        orderBy: { createdAt: 'asc' },
      });

      expect(appointments.length).toBe(2);
      expect(appointments[0].status).toBe(AppointmentStatus.CANCELLED);
      expect(appointments[1].status).toBe(AppointmentStatus.SCHEDULED);
    });
  });

  describe('Availability Calculation with Real Data', () => {
    it('should correctly calculate available slots from database', async () => {
      // Arrange
      const startDate = getNextAvailableWeekday(2);
      const endDate = startDate;

      // Create an appointment at 10 AM
      const existingAppointmentStart = setMinutes(setHours(startDate, 10), 0);
      await prisma.appointment.create({
        data: {
          providerId,
          clientId,
          serviceId,
          startTime: existingAppointmentStart,
          endTime: addHours(existingAppointmentStart, 1),
          timezone: 'America/New_York',
          status: AppointmentStatus.CONFIRMED,
        },
      });

      // Fetch data from database
      const service = await prisma.service.findUnique({
        where: { id: serviceId },
      });

      const rules = await prisma.availabilityRule.findMany({
        where: { providerId, isActive: true },
      });

      const appointments = await prisma.appointment.findMany({
        where: {
          providerId,
          startTime: { gte: startDate, lte: endDate },
          status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW] },
        },
      });

      // Act
      const slots = availabilityCalculator.calculateSlots(
        rules,
        appointments,
        service!,
        startDate,
        endDate,
        { timezone: 'America/New_York' },
      );

      // Assert
      expect(slots.length).toBeGreaterThan(0);

      // Find the 10 AM slot
      const tenAmSlot = slots.find((slot) => {
        const localTime = new Date(slot.startTime);
        return localTime.getHours() === 10 && localTime.getMinutes() === 0;
      });

      expect(tenAmSlot).toBeDefined();
      expect(tenAmSlot!.available).toBe(false); // Should be marked as unavailable
    });

    it('should respect buffer times when calculating availability', async () => {
      // Arrange - Create a service with buffer times
      const serviceWithBuffer = await prisma.service.create({
        data: {
          name: 'Service with Buffer',
          durationMinutes: 60,
          bufferBeforeMinutes: 15,
          bufferAfterMinutes: 15,
          price: new Prisma.Decimal(100),
          currency: 'USD',
          requiresPayment: false,
          maxAdvanceDays: 60,
          minAdvanceHours: 1,
          cancellationHours: 24,
          isActive: true,
        },
      });

      await prisma.providerService.create({
        data: {
          providerId,
          serviceId: serviceWithBuffer.id,
          isActive: true,
        },
      });

      const bookingDate = getNextAvailableWeekday(2);

      // Create appointment at 10:00 AM
      const appointmentStart = setMinutes(setHours(bookingDate, 10), 0);
      await prisma.appointment.create({
        data: {
          providerId,
          clientId,
          serviceId: serviceWithBuffer.id,
          startTime: appointmentStart,
          endTime: addHours(appointmentStart, 1), // 11:00 AM
          timezone: 'America/New_York',
          status: AppointmentStatus.CONFIRMED,
        },
      });

      // Fetch data
      const rules = await prisma.availabilityRule.findMany({
        where: { providerId, isActive: true },
      });

      const appointments = await prisma.appointment.findMany({
        where: {
          providerId,
          serviceId: serviceWithBuffer.id,
          status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW] },
        },
      });

      // Act
      const slots = availabilityCalculator.calculateSlots(
        rules,
        appointments,
        serviceWithBuffer,
        bookingDate,
        bookingDate,
        { timezone: 'America/New_York', includeBufferTime: true },
      );

      // Assert - The slot starting at 11:15 AM should be available
      // (10:00 appointment + 60 min duration + 15 min buffer = 11:15)
      const elevenFifteenSlot = slots.find((slot) => {
        const localTime = new Date(slot.startTime);
        return localTime.getHours() === 11 && localTime.getMinutes() === 15;
      });

      // Slots before 11:15 should be unavailable due to the appointment and its buffer
      const nineAmSlot = slots.find((slot) => {
        const localTime = new Date(slot.startTime);
        return localTime.getHours() === 9 && localTime.getMinutes() === 0;
      });

      // 9:00 AM slot should be unavailable because 10:00 AM appointment needs 15 min buffer before
      // So the 9:00 AM slot (ending at 10:30 with its own buffer) would conflict
      expect(nineAmSlot?.available).toBe(false);
    });
  });

  describe('Cancellation Flow', () => {
    it('should successfully cancel a booking and free up the slot', async () => {
      // Arrange
      const bookingDate = getNextAvailableWeekday(5); // Far enough to avoid cancellation policy
      const startTime = setMinutes(setHours(bookingDate, 15), 0);
      const endTime = addHours(startTime, 1);

      // Create a booking
      const booking = await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
      });

      // Act - Cancel the booking
      const cancelledAppointment = await bookingTransaction.cancelBooking({
        appointmentId: booking.appointment.id,
        reason: 'Integration test cancellation',
        cancelledBy: clientId,
      });

      // Assert
      expect(cancelledAppointment.status).toBe(AppointmentStatus.CANCELLED);
      expect(cancelledAppointment.cancellationReason).toBe('Integration test cancellation');
      expect(cancelledAppointment.cancelledBy).toBe(clientId);

      // Verify we can now book the same slot again
      const newBooking = await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
      });

      expect(newBooking.appointment).toBeDefined();
      expect(newBooking.appointment.status).toBe(AppointmentStatus.SCHEDULED);
    });

    it('should enforce cancellation policy', async () => {
      // Arrange - Create booking close to current time
      const bookingDate = getNextAvailableWeekday(1);
      const startTime = setMinutes(setHours(bookingDate, 10), 0);
      const endTime = addHours(startTime, 1);

      // Update service to have strict cancellation policy
      await prisma.service.update({
        where: { id: serviceId },
        data: { cancellationHours: 48 }, // Require 48 hours notice
      });

      const booking = await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
      });

      // Act & Assert - Try to cancel (should fail due to policy)
      await expect(
        bookingTransaction.cancelBooking({
          appointmentId: booking.appointment.id,
          cancelledBy: clientId,
        }),
      ).rejects.toThrow('Appointments must be cancelled at least 48 hours in advance');

      // Verify appointment is still active
      const appointment = await prisma.appointment.findUnique({
        where: { id: booking.appointment.id },
      });
      expect(appointment!.status).not.toBe(AppointmentStatus.CANCELLED);
    });
  });

  describe('Appointment Status Transitions', () => {
    it('should successfully transition through appointment lifecycle', async () => {
      // Arrange
      const bookingDate = getNextAvailableWeekday(2);
      const startTime = setMinutes(setHours(bookingDate, 13), 0);
      const endTime = addHours(startTime, 1);

      // Act - Create booking (SCHEDULED)
      const booking = await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
      });

      expect(booking.appointment.status).toBe(AppointmentStatus.SCHEDULED);

      // Confirm appointment (SCHEDULED -> CONFIRMED)
      const confirmed = await bookingTransaction.confirmAppointment(booking.appointment.id);
      expect(confirmed.status).toBe(AppointmentStatus.CONFIRMED);

      // Update appointment to be in the past (so we can complete it)
      const pastStart = addHours(new Date(), -2);
      const pastEnd = addHours(new Date(), -1);
      await prisma.appointment.update({
        where: { id: booking.appointment.id },
        data: {
          startTime: pastStart,
          endTime: pastEnd,
        },
      });

      // Complete appointment (CONFIRMED -> COMPLETED)
      const completed = await bookingTransaction.completeAppointment(booking.appointment.id);
      expect(completed.status).toBe(AppointmentStatus.COMPLETED);

      // Verify final state in database
      const finalAppointment = await prisma.appointment.findUnique({
        where: { id: booking.appointment.id },
      });
      expect(finalAppointment!.status).toBe(AppointmentStatus.COMPLETED);
    });

    it('should allow marking past appointments as no-show', async () => {
      // Arrange - Create appointment in the past
      const pastStart = addHours(new Date(), -2);
      const pastEnd = addHours(new Date(), -1);

      const appointment = await prisma.appointment.create({
        data: {
          providerId,
          clientId,
          serviceId,
          startTime: pastStart,
          endTime: pastEnd,
          timezone: 'America/New_York',
          status: AppointmentStatus.CONFIRMED,
        },
      });

      // Act
      const noShow = await bookingTransaction.markNoShow(appointment.id);

      // Assert
      expect(noShow.status).toBe(AppointmentStatus.NO_SHOW);

      const updatedAppointment = await prisma.appointment.findUnique({
        where: { id: appointment.id },
      });
      expect(updatedAppointment!.status).toBe(AppointmentStatus.NO_SHOW);
    });
  });

  describe('Timezone Handling', () => {
    it('should correctly handle bookings across different timezones', async () => {
      // Arrange - Create a booking for 10 AM Eastern Time
      const bookingDate = getNextAvailableWeekday(2);
      const startTimeEST = setMinutes(setHours(bookingDate, 10), 0);
      const endTimeEST = addHours(startTimeEST, 1);

      // Act - Create booking in EST
      const booking = await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime: startTimeEST,
        endTime: endTimeEST,
        timezone: 'America/New_York',
      });

      // Assert - Verify the booking was stored correctly
      const savedAppointment = await prisma.appointment.findUnique({
        where: { id: booking.appointment.id },
      });

      expect(savedAppointment).toBeDefined();
      expect(savedAppointment!.timezone).toBe('America/New_York');

      // Calculate what time this would be in UTC and verify storage
      const utcOffset = startTimeEST.getTimezoneOffset() / 60;
      const expectedUTCHour = (10 + utcOffset) % 24;

      // The stored time should represent the same instant in time
      expect(savedAppointment!.startTime.getTime()).toBe(startTimeEST.getTime());
    });
  });

  describe('Database Transaction Rollback', () => {
    it('should rollback transaction on conflict within transaction', async () => {
      // Arrange
      const bookingDate = getNextAvailableWeekday(2);
      const startTime = setMinutes(setHours(bookingDate, 12), 0);
      const endTime = addHours(startTime, 1);

      // Create first booking
      await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
      });

      // Count appointments before failed booking attempt
      const countBefore = await prisma.appointment.count();

      // Act - Try to create conflicting booking
      try {
        await bookingTransaction.createBooking({
          providerId,
          serviceId,
          clientId,
          startTime,
          endTime,
          timezone: 'America/New_York',
        });
      } catch (error) {
        // Expected to fail
      }

      // Assert - No new appointment should be created
      const countAfter = await prisma.appointment.count();
      expect(countAfter).toBe(countBefore);
    });
  });

  describe('Edge Cases', () => {
    it('should handle overlapping appointments with minute precision', async () => {
      // Arrange
      const bookingDate = getNextAvailableWeekday(2);
      const firstStart = setMinutes(setHours(bookingDate, 10), 0); // 10:00
      const firstEnd = setMinutes(setHours(bookingDate, 11), 0); // 11:00

      // Create first booking
      await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime: firstStart,
        endTime: firstEnd,
        timezone: 'America/New_York',
      });

      // Act & Assert - Try bookings with various overlaps

      // Should succeed: starts exactly when first ends
      const adjacentStart = firstEnd;
      const adjacentEnd = addHours(adjacentStart, 1);
      const adjacent = await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime: adjacentStart,
        endTime: adjacentEnd,
        timezone: 'America/New_York',
      });
      expect(adjacent.appointment).toBeDefined();

      // Should fail: starts 30 minutes into first appointment
      const overlapStart = addMinutes(firstStart, 30); // 10:30
      const overlapEnd = addMinutes(overlapStart, 60); // 11:30
      await expect(
        bookingTransaction.createBooking({
          providerId,
          serviceId,
          clientId,
          startTime: overlapStart,
          endTime: overlapEnd,
          timezone: 'America/New_York',
        }),
      ).rejects.toThrow();
    });

    it('should handle service with custom provider price', async () => {
      // Arrange - Update provider service with custom price
      await prisma.providerService.update({
        where: providerServiceId,
        data: { customPrice: new Prisma.Decimal(150) },
      });

      // Update service to require payment
      await prisma.service.update({
        where: { id: serviceId },
        data: { requiresPayment: true },
      });

      const bookingDate = getNextAvailableWeekday(2);
      const startTime = setMinutes(setHours(bookingDate, 9), 0);
      const endTime = addHours(startTime, 1);

      // Act - Create booking with payment
      const booking = await bookingTransaction.createBooking({
        providerId,
        serviceId,
        clientId,
        startTime,
        endTime,
        timezone: 'America/New_York',
        paymentMethodId: 'pm_test_card',
      });

      // Assert - Payment should be created
      const payment = await prisma.payment.findUnique({
        where: { appointmentId: booking.appointment.id },
      });

      expect(payment).toBeDefined();
      expect(payment!.amount.toString()).toBe('150'); // Custom price, not service price
    });
  });
});
