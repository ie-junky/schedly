# Test Architecture - Schedly Booking System

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Test Suite                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────┐ │
│  │   Unit Tests     │  │ Integration Tests│  │  Test Utils  │ │
│  │   (Fast, Mock)   │  │  (Real Database) │  │  (Helpers)   │ │
│  └──────────────────┘  └──────────────────┘  └──────────────┘ │
│           │                      │                    │         │
│           │                      │                    │         │
│           └──────────────────────┴────────────────────┘         │
│                              │                                  │
└──────────────────────────────┼──────────────────────────────────┘
                               │
                               ▼
            ┌──────────────────────────────────┐
            │    Application Under Test        │
            │                                  │
            │  ┌────────────┐  ┌────────────┐ │
            │  │  Booking   │  │Availability│ │
            │  │Transaction │  │Calculator  │ │
            │  └────────────┘  └────────────┘ │
            │                                  │
            │  ┌────────────┐  ┌────────────┐ │
            │  │  Prisma    │  │  External  │ │
            │  │  Service   │  │  Services  │ │
            │  └────────────┘  └────────────┘ │
            └──────────────────────────────────┘
```

## Test Layer Organization

### Layer 1: Unit Tests (Isolation)

```
src/modules/
├── bookings/
│   ├── booking.transaction.ts          (Source)
│   └── __tests__/
│       └── booking.transaction.spec.ts (Unit Tests)
│
└── availability/
    ├── availability.calculator.ts      (Source)
    └── __tests__/
        └── availability.calculator.spec.ts (Unit Tests)

Dependencies: Fully Mocked
├── Prisma Client (MockPrismaService)
├── Payments Service (MockPaymentsService)
├── Notifications Service (MockNotificationsService)
└── Availability Calculator (MockAvailabilityCalculator)
```

**Characteristics:**
- ⚡ Fast (milliseconds per test)
- 🔒 Isolated (no external dependencies)
- 🎯 Focused (test one function at a time)
- 🔄 Repeatable (same result every time)

### Layer 2: Integration Tests (Real Database)

```
test/
└── integration/
    └── booking-flow.spec.ts            (Integration Tests)

Dependencies: Real + Mocked
├── ✅ Prisma Client (Real PostgreSQL)
├── ❌ Payments Service (Mocked)
└── ❌ Notifications Service (Mocked)
```

**Characteristics:**
- 🐢 Slower (seconds per test)
- 🔗 Connected (uses real database)
- 🌊 End-to-end (tests full workflows)
- 📊 Comprehensive (tests data persistence)

### Layer 3: Test Infrastructure

```
src/test/
├── factories/
│   └── user.factory.ts        (Test Data Generators)
│
├── mocks/
│   ├── prisma.mock.ts         (Database Mocks)
│   └── services.mock.ts       (Service Mocks)
│
└── setup/
    └── test-utils.ts          (Helper Functions)

test/
├── setup.ts                   (Global Test Setup)
└── jest-e2e.json             (E2E Configuration)
```

## Test Data Flow

### Unit Test Data Flow

```
Test Suite
    │
    ├─► Create Test Data (Factories)
    │       │
    │       └─► createTestProvider()
    │       └─► createTestService()
    │       └─► createTestAppointment()
    │
    ├─► Setup Mocks
    │       │
    │       └─► MockPrismaService.mockTransaction()
    │       └─► MockPaymentsService.mockSuccessfulPayment()
    │
    ├─► Execute Test
    │       │
    │       └─► bookingTransaction.createBooking(dto)
    │
    └─► Assert Results
            │
            └─► expect(result.appointment).toBeDefined()
            └─► expect(mock).toHaveBeenCalledWith(...)
```

### Integration Test Data Flow

```
Test Suite
    │
    ├─► Setup Test Database
    │       │
    │       └─► Create User in DB
    │       └─► Create Provider in DB
    │       └─► Create Service in DB
    │       └─► Create Availability Rules in DB
    │
    ├─► Execute Test
    │       │
    │       └─► bookingTransaction.createBooking(dto)
    │           │
    │           └─► Real Prisma Transaction
    │               │
    │               └─► Read from PostgreSQL
    │               └─► Write to PostgreSQL
    │               └─► Conflict Detection in DB
    │
    ├─► Verify in Database
    │       │
    │       └─► Query appointment from DB
    │       └─► Verify data persisted correctly
    │
    └─► Cleanup
            │
            └─► Delete all test data
```

## Mock Architecture

### MockPrismaService Structure

```
MockPrismaService
    │
    ├─► Model Mocks (jest-mock-extended)
    │   ├─► user: DeepMockProxy<PrismaClient['user']>
    │   ├─► provider: DeepMockProxy<PrismaClient['provider']>
    │   ├─► service: DeepMockProxy<PrismaClient['service']>
    │   ├─► appointment: DeepMockProxy<PrismaClient['appointment']>
    │   └─► payment: DeepMockProxy<PrismaClient['payment']>
    │
    ├─► Transaction Support
    │   └─► $transaction: jest.fn()
    │       └─► Executes callback with mock context
    │
    └─► Helper Methods
        ├─► mockSuccessfulTransaction(result)
        ├─► mockFailedTransaction(error)
        └─► resetMocks()
```

### Service Mock Pattern

```typescript
class MockPaymentsService {
    // Mock implementations
    createPaymentIntent = jest.fn()
    refundPayment = jest.fn()

    // Helper to setup common scenarios
    mockSuccessfulPaymentIntent() {
        this.createPaymentIntent.mockResolvedValue({
            id: 'pi_test',
            client_secret: 'secret',
            // ...
        })
    }

    // Reset for next test
    resetMocks() {
        this.createPaymentIntent.mockReset()
        this.refundPayment.mockReset()
    }
}
```

## Test Execution Flow

### Local Development

```
Developer writes code
    │
    ├─► npm test --watch
    │       │
    │       └─► Jest watches files
    │       └─► Runs affected tests on change
    │       └─► Shows results in terminal
    │
    └─► Test fails ❌
            │
            └─► Fix code
            └─► Tests re-run automatically
            └─► Test passes ✅
```

### CI/CD Pipeline

```
Git Push
    │
    ├─► CI Server (GitHub Actions)
    │       │
    │       ├─► Setup Environment
    │       │   ├─► Start PostgreSQL container
    │       │   ├─► Install dependencies
    │       │   └─► Run migrations
    │       │
    │       ├─► Run Unit Tests
    │       │   └─► npm test
    │       │
    │       ├─► Run Integration Tests
    │       │   └─► npm run test:e2e
    │       │
    │       ├─► Generate Coverage
    │       │   └─► npm run test:cov
    │       │
    │       └─► Upload Results
    │           └─► Coverage Report
    │           └─► Test Results
    │
    ├─► All Pass ✅
    │   └─► Deploy to staging/production
    │
    └─► Some Fail ❌
        └─► Block merge
        └─► Notify developer
```

## Test Categories by Purpose

### 1. Functional Tests (What it does)

```
✓ Creates booking successfully
✓ Calculates available time slots
✓ Processes payment via Stripe
✓ Sends confirmation emails
✓ Cancels booking and refunds
```

### 2. Validation Tests (Input checking)

```
✓ Rejects past bookings
✓ Rejects invalid provider
✓ Requires payment method when needed
✓ Enforces min/max advance booking
✓ Enforces cancellation policy
```

### 3. Integration Tests (How it works together)

```
✓ End-to-end booking flow
✓ Prevents double-booking
✓ Handles concurrent bookings
✓ Persists data correctly
✓ Maintains data integrity
```

### 4. Edge Case Tests (Boundary conditions)

```
✓ Timezone boundaries
✓ Minute-precision overlaps
✓ Buffer time conflicts
✓ Service duration vs availability window
✓ Multiple rules same day
```

### 5. Error Handling Tests (Failure scenarios)

```
✓ Payment service failure
✓ Database transaction rollback
✓ Notification service failure
✓ Network timeouts
✓ Invalid data formats
```

## Test Data Management

### Factory Pattern

```typescript
// Simple usage
const user = createTestUser()

// With overrides
const inactiveProvider = createTestProvider({
    isActive: false
})

// Relationships
const booking = createTestAppointment({
    providerId: provider.id,
    clientId: user.id,
    serviceId: service.id
})
```

### Test Data Lifecycle

```
Before Test:
├─► Generate unique IDs
├─► Create test data with factories
└─► Setup mocks/database

During Test:
├─► Execute test logic
└─► Verify results

After Test:
├─► Reset mocks
├─► Clear database (integration tests)
└─► Release resources
```

## Performance Characteristics

### Unit Tests Performance

```
Average test execution time: 5-10ms
Number of tests: 73+
Total execution time: ~5-10 seconds

Bottlenecks: None (fully mocked)
Optimization: Parallel execution (Jest default)
```

### Integration Tests Performance

```
Average test execution time: 500-2000ms
Number of tests: 15+
Total execution time: ~10-30 seconds

Bottlenecks:
├─► Database connections
├─► Database queries
└─► Transaction commits

Optimizations:
├─► Database connection pooling
├─► Bulk data cleanup
├─► Reuse database connections
└─► Run in isolated transactions
```

## Coverage Strategy

### Critical Path Coverage (95%+)

```
Priority 1 (Must have 95%+ coverage):
├─► Booking creation logic
├─► Conflict detection
├─► Payment processing
├─► Cancellation with refunds
└─► Transaction safety
```

### Important Path Coverage (85%+)

```
Priority 2 (Should have 85%+ coverage):
├─► Availability calculations
├─► Timezone conversions
├─► Buffer time handling
├─► Appointment status transitions
└─► Validation logic
```

### Nice-to-Have Coverage (70%+)

```
Priority 3 (Can have 70%+ coverage):
├─► Notification scheduling
├─► Error logging
├─► Utility functions
└─► Configuration loading
```

## Test Maintenance Strategy

### Adding New Tests

```
1. Identify what to test
    │
    ├─► New feature?
    │   └─► Add unit tests + integration test
    │
    ├─► Bug fix?
    │   └─► Add regression test
    │
    └─► Refactoring?
        └─► Ensure existing tests still pass
```

### Updating Existing Tests

```
1. Code changes
    │
    ├─► Behavior changed?
    │   └─► Update test expectations
    │
    ├─► API changed?
    │   └─► Update test setup/assertions
    │
    └─► Bug fixed?
        └─► Verify tests now pass
```

### Deprecating Tests

```
1. Feature removed
    │
    └─► Delete associated tests
        └─► Verify coverage remains adequate
```

## Integration with Development Workflow

```
Feature Development Cycle:

Write Test (TDD)
    ↓
Test Fails (Red)
    ↓
Write Code
    ↓
Test Passes (Green)
    ↓
Refactor
    ↓
Tests Still Pass
    ↓
Commit
    ↓
CI Runs All Tests
    ↓
Deploy ✅
```

## Conclusion

This test architecture provides:

✅ **Fast feedback** - Unit tests run in seconds
✅ **High confidence** - Integration tests verify end-to-end
✅ **Easy maintenance** - Clear structure and utilities
✅ **Comprehensive coverage** - All critical paths tested
✅ **Future-proof** - Easy to add new tests

The architecture follows industry best practices and supports both rapid development and high quality standards.
