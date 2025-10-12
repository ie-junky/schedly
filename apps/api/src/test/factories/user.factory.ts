import { User, Provider, AppointmentStatus } from '@prisma/client';
import { addDays, addHours } from 'date-fns';

/**
 * Factory for creating test users
 */
export const createTestUser = (overrides: Partial<User> = {}): User => {
  const timestamp = new Date();
  return {
    id: `user_${Math.random().toString(36).substr(2, 9)}`,
    email: `test_${Math.random().toString(36).substr(2, 9)}@example.com`,
    firstName: 'Test',
    lastName: 'User',
    phone: '+1234567890',
    timezone: 'America/New_York',
    locale: 'en',
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
};

/**
 * Factory for creating test providers
 */
export const createTestProvider = (overrides: Partial<Provider> = {}): Provider => {
  const timestamp = new Date();
  return {
    id: `provider_${Math.random().toString(36).substr(2, 9)}`,
    userId: overrides.userId || `user_${Math.random().toString(36).substr(2, 9)}`,
    displayName: 'Dr. Test Provider',
    bio: 'Test provider bio',
    avatarUrl: 'https://example.com/avatar.jpg',
    isActive: true,
    settings: {},
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
};

/**
 * Factory for creating test services
 */
export const createTestService = (overrides: any = {}): any => {
  const timestamp = new Date();
  return {
    id: `service_${Math.random().toString(36).substr(2, 9)}`,
    name: 'Test Consultation',
    description: 'A test consultation service',
    durationMinutes: 60,
    price: 100,
    currency: 'USD',
    requiresPayment: false,
    maxAdvanceDays: 60,
    minAdvanceHours: 24,
    cancellationHours: 24,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 0,
    isActive: true,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
};

/**
 * Factory for creating test appointments
 */
export const createTestAppointment = (overrides: any = {}): any => {
  const timestamp = new Date();
  const startTime = addDays(new Date(), 1);
  const endTime = addHours(startTime, 1);

  return {
    id: `appointment_${Math.random().toString(36).substr(2, 9)}`,
    providerId: overrides.providerId || `provider_${Math.random().toString(36).substr(2, 9)}`,
    clientId: overrides.clientId || `user_${Math.random().toString(36).substr(2, 9)}`,
    serviceId: overrides.serviceId || `service_${Math.random().toString(36).substr(2, 9)}`,
    status: AppointmentStatus.SCHEDULED,
    startTime,
    endTime,
    timezone: 'America/New_York',
    notes: null,
    internalNotes: null,
    cancellationReason: null,
    cancelledAt: null,
    cancelledBy: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
};

/**
 * Factory for creating test availability rules
 */
export const createTestAvailabilityRule = (overrides: any = {}): any => {
  const timestamp = new Date();
  return {
    id: `rule_${Math.random().toString(36).substr(2, 9)}`,
    providerId: overrides.providerId || `provider_${Math.random().toString(36).substr(2, 9)}`,
    dayOfWeek: 1, // Monday
    startTime: '09:00',
    endTime: '17:00',
    isActive: true,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
};

/**
 * Factory for creating test payment records
 */
export const createTestPayment = (overrides: any = {}): any => {
  const timestamp = new Date();
  return {
    id: `payment_${Math.random().toString(36).substr(2, 9)}`,
    appointmentId: overrides.appointmentId || `appointment_${Math.random().toString(36).substr(2, 9)}`,
    amount: 100,
    currency: 'USD',
    status: 'PENDING',
    stripePaymentIntentId: `pi_${Math.random().toString(36).substr(2, 9)}`,
    stripeCustomerId: `cus_${Math.random().toString(36).substr(2, 9)}`,
    metadata: {},
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  };
};

/**
 * Factory for creating test provider-service associations
 */
export const createTestProviderService = (overrides: any = {}): any => {
  const timestamp = new Date();
  return {
    providerId: overrides.providerId || `provider_${Math.random().toString(36).substr(2, 9)}`,
    serviceId: overrides.serviceId || `service_${Math.random().toString(36).substr(2, 9)}`,
    isActive: true,
    customDuration: null,
    customPrice: null,
    createdAt: timestamp,
    ...overrides,
  };
};
