/**
 * Jest Setup for E2E/Integration Tests
 *
 * This file runs before all tests to set up the testing environment
 */

// Set longer timeout for integration tests that use real database
jest.setTimeout(30000);

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/schedly_test';

// Mock console methods to reduce noise in test output
// Uncomment if you want to suppress console output during tests
// global.console = {
//   ...console,
//   log: jest.fn(),
//   debug: jest.fn(),
//   info: jest.fn(),
//   warn: jest.fn(),
// };

// Setup any global test utilities or mocks here
beforeAll(() => {
  // Global setup code
});

afterAll(() => {
  // Global cleanup code
});
