import { PrismaClient } from '@prisma/client';
import { mockDeep, mockReset, DeepMockProxy } from 'jest-mock-extended';

/**
 * Create a mock Prisma client for testing
 * This provides type-safe mocks for all Prisma operations
 */
export const createMockPrismaClient = (): DeepMockProxy<PrismaClient> => {
  return mockDeep<PrismaClient>();
};

/**
 * Mock PrismaService for NestJS testing
 */
export class MockPrismaService {
  user = mockDeep<PrismaClient['user']>();
  provider = mockDeep<PrismaClient['provider']>();
  service = mockDeep<PrismaClient['service']>();
  appointment = mockDeep<PrismaClient['appointment']>();
  availabilityRule = mockDeep<PrismaClient['availabilityRule']>();
  payment = mockDeep<PrismaClient['payment']>();
  providerService = mockDeep<PrismaClient['providerService']>();

  // Mock transaction support
  $transaction = jest.fn();

  // Mock query raw
  $queryRaw = jest.fn();
  $executeRaw = jest.fn();

  // Reset all mocks
  resetMocks() {
    mockReset(this.user);
    mockReset(this.provider);
    mockReset(this.service);
    mockReset(this.appointment);
    mockReset(this.availabilityRule);
    mockReset(this.payment);
    mockReset(this.providerService);
    this.$transaction.mockReset();
    this.$queryRaw.mockReset();
    this.$executeRaw.mockReset();
  }

  /**
   * Helper to mock a successful transaction
   * @param callback The transaction callback that will be executed
   */
  mockSuccessfulTransaction<T>(result: T) {
    this.$transaction.mockImplementation(async (callback: any) => {
      // Execute the callback with mock transaction context
      return await callback(this);
    });
    return result;
  }

  /**
   * Helper to mock a failed transaction
   * @param error The error to throw
   */
  mockFailedTransaction(error: Error) {
    this.$transaction.mockRejectedValue(error);
  }
}

/**
 * Create a mock transaction context
 * This allows testing code that uses Prisma transactions
 */
export const createMockTransactionClient = () => {
  const mockClient = new MockPrismaService();
  return mockClient;
};
