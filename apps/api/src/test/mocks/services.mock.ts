import { PaymentStatus } from '@prisma/client';

/**
 * Mock PaymentsService for testing
 */
export class MockPaymentsService {
  createPaymentIntent = jest.fn();
  refundPayment = jest.fn();
  capturePayment = jest.fn();
  getPaymentStatus = jest.fn();

  resetMocks() {
    this.createPaymentIntent.mockReset();
    this.refundPayment.mockReset();
    this.capturePayment.mockReset();
    this.getPaymentStatus.mockReset();
  }

  /**
   * Mock successful payment intent creation
   */
  mockSuccessfulPaymentIntent(overrides = {}) {
    const paymentIntent = {
      id: `pi_${Math.random().toString(36).substr(2, 9)}`,
      client_secret: `pi_${Math.random().toString(36).substr(2, 9)}_secret_${Math.random().toString(36).substr(2, 9)}`,
      amount: 10000, // $100.00 in cents
      currency: 'usd',
      status: 'requires_confirmation',
      customer: `cus_${Math.random().toString(36).substr(2, 9)}`,
      ...overrides,
    };

    this.createPaymentIntent.mockResolvedValue(paymentIntent);
    return paymentIntent;
  }

  /**
   * Mock successful refund
   */
  mockSuccessfulRefund(overrides = {}) {
    const refund = {
      id: `re_${Math.random().toString(36).substr(2, 9)}`,
      amount: 10000,
      currency: 'usd',
      status: 'succeeded',
      ...overrides,
    };

    this.refundPayment.mockResolvedValue(refund);
    return refund;
  }

  /**
   * Mock failed payment
   */
  mockFailedPayment(error: Error) {
    this.createPaymentIntent.mockRejectedValue(error);
  }
}

/**
 * Mock NotificationsService for testing
 */
export class MockNotificationsService {
  scheduleAppointmentNotifications = jest.fn();
  sendCancellationNotification = jest.fn();
  sendConfirmationNotification = jest.fn();
  sendReminderNotification = jest.fn();

  resetMocks() {
    this.scheduleAppointmentNotifications.mockReset();
    this.sendCancellationNotification.mockReset();
    this.sendConfirmationNotification.mockReset();
    this.sendReminderNotification.mockReset();
  }

  /**
   * Mock successful notification sending
   */
  mockSuccessfulNotifications() {
    this.scheduleAppointmentNotifications.mockResolvedValue(undefined);
    this.sendCancellationNotification.mockResolvedValue(undefined);
    this.sendConfirmationNotification.mockResolvedValue(undefined);
    this.sendReminderNotification.mockResolvedValue(undefined);
  }

  /**
   * Mock failed notification
   */
  mockFailedNotification(error: Error) {
    this.scheduleAppointmentNotifications.mockRejectedValue(error);
    this.sendCancellationNotification.mockRejectedValue(error);
  }
}

/**
 * Mock AvailabilityCalculator for testing
 */
export class MockAvailabilityCalculator {
  calculateSlots = jest.fn();
  isSlotAvailable = jest.fn();
  getNextAvailableSlot = jest.fn();
  groupSlotsByDate = jest.fn();

  resetMocks() {
    this.calculateSlots.mockReset();
    this.isSlotAvailable.mockReset();
    this.getNextAvailableSlot.mockReset();
    this.groupSlotsByDate.mockReset();
  }

  /**
   * Mock slot as available
   */
  mockSlotAvailable(available = true) {
    this.isSlotAvailable.mockReturnValue(available);
  }

  /**
   * Mock available slots
   */
  mockAvailableSlots(slots: any[]) {
    this.calculateSlots.mockReturnValue(slots);
  }
}
