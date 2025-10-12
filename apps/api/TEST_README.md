# Schedly API Test Suite

Comprehensive test suite for the Schedly booking system MVP, covering unit tests, integration tests, and end-to-end tests.

## Test Structure

```
apps/api/
├── src/
│   ├── modules/
│   │   ├── bookings/
│   │   │   └── __tests__/
│   │   │       └── booking.transaction.spec.ts    # Unit tests for booking logic
│   │   └── availability/
│   │       └── __tests__/
│   │           └── availability.calculator.spec.ts # Unit tests for availability
│   └── test/
│       ├── factories/
│       │   └── user.factory.ts                     # Test data factories
│       ├── mocks/
│       │   ├── prisma.mock.ts                      # Prisma client mocks
│       │   └── services.mock.ts                    # Service mocks
│       └── setup/
│           └── test-utils.ts                       # Test utilities
└── test/
    ├── integration/
    │   └── booking-flow.spec.ts                    # Integration tests
    ├── jest-e2e.json                               # E2E Jest config
    └── setup.ts                                    # E2E test setup
```

## Test Categories

### 1. Unit Tests

Unit tests focus on testing individual components in isolation using mocks for dependencies.

**Location:** `src/modules/*/__tests__/*.spec.ts`

**Coverage:**
- BookingTransaction:
  - Creating bookings with/without payment
  - Cancellation with refunds
  - Appointment status transitions
  - Transaction safety and rollback
  - Validation errors
  - Notification handling

- AvailabilityCalculator:
  - Slot generation across multiple days
  - Buffer time handling
  - Conflict detection
  - Timezone conversions
  - Booking advance constraints

### 2. Integration Tests

Integration tests use a real database to test complete workflows end-to-end.

**Location:** `test/integration/*.spec.ts`

**Coverage:**
- Complete booking flow with database
- Concurrent booking prevention
- Cancellation and rebooking
- Appointment lifecycle transitions
- Timezone handling with real data
- Database transaction rollback scenarios

### 3. Test Utilities

Reusable test helpers, factories, and mocks to make testing easier.

**Factories:** Create test data instances
**Mocks:** Mock external services (Prisma, Payments, Notifications)
**Utilities:** Helper functions for dates, async operations, and assertions

## Running Tests

### Prerequisites

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up test database:**
   ```bash
   # Create a test database
   createdb schedly_test

   # Set the test database URL
   export DATABASE_URL="postgresql://user:password@localhost:5432/schedly_test"

   # Run migrations
   npm run db:push
   ```

### Running All Tests

```bash
# Run all unit tests
npm test

# Run tests in watch mode (for development)
npm run test:watch

# Run tests with coverage
npm run test:cov
```

### Running Specific Test Suites

```bash
# Run only BookingTransaction tests
npm test -- booking.transaction.spec

# Run only AvailabilityCalculator tests
npm test -- availability.calculator.spec

# Run integration tests
npm run test:e2e
```

### Running Tests with Filters

```bash
# Run tests matching a pattern
npm test -- --testNamePattern="should create booking"

# Run a specific test file
npm test -- src/modules/bookings/__tests__/booking.transaction.spec.ts
```

## Environment Variables

For integration tests, set these environment variables:

```bash
# Test database connection
export DATABASE_URL="postgresql://user:password@localhost:5432/schedly_test"

# Optional: Stripe test keys (if testing payment integration)
export STRIPE_SECRET_KEY="sk_test_..."

# Optional: SendGrid API key (if testing notifications)
export SENDGRID_API_KEY="SG...."
```

## Test Database Setup

### Using Docker (Recommended)

```bash
# Start a PostgreSQL container for testing
docker run --name schedly-test-db \
  -e POSTGRES_USER=test \
  -e POSTGRES_PASSWORD=test \
  -e POSTGRES_DB=schedly_test \
  -p 5433:5432 \
  -d postgres:15

# Set the database URL
export DATABASE_URL="postgresql://test:test@localhost:5433/schedly_test"

# Run migrations
npm run db:push
```

### Using Local PostgreSQL

```bash
# Create test database
createdb schedly_test

# Set the database URL
export DATABASE_URL="postgresql://localhost:5432/schedly_test"

# Run migrations
npm run db:push
```

### Resetting Test Database

```bash
# Reset the test database (drops and recreates schema)
npm run db:push -- --force-reset
```

## Test Coverage

To generate a coverage report:

```bash
# Generate coverage for unit tests
npm run test:cov

# View coverage report
open coverage/lcov-report/index.html
```

### Coverage Goals

- **Overall Coverage:** > 80%
- **Critical Paths:** > 95%
  - Booking creation and validation
  - Conflict detection
  - Payment processing
  - Cancellation and refunds

## Writing New Tests

### Test Structure (AAA Pattern)

Follow the Arrange-Act-Assert pattern:

```typescript
it('should create a booking successfully', async () => {
  // Arrange - Set up test data and mocks
  const provider = createTestProvider();
  const service = createTestService();
  const dto = { /* ... */ };

  prisma.service.findUnique = jest.fn().mockResolvedValue(service);

  // Act - Execute the function being tested
  const result = await bookingTransaction.createBooking(dto);

  // Assert - Verify the results
  expect(result.appointment).toBeDefined();
  expect(result.appointment.status).toBe(AppointmentStatus.SCHEDULED);
});
```

### Using Factories

```typescript
import {
  createTestUser,
  createTestProvider,
  createTestService
} from '../../../test/factories/user.factory';

// Create test data with defaults
const user = createTestUser();

// Override specific fields
const provider = createTestProvider({
  isActive: false
});
```

### Using Mocks

```typescript
import { MockPrismaService } from '../../../test/mocks/prisma.mock';
import { MockPaymentsService } from '../../../test/mocks/services.mock';

const prisma = new MockPrismaService();
const payments = new MockPaymentsService();

// Mock successful payment
payments.mockSuccessfulPaymentIntent();

// Mock transaction
prisma.$transaction.mockImplementation(async (callback) => {
  return await callback(prisma);
});
```

## Debugging Tests

### Running Tests in Debug Mode

```bash
# Run Jest in debug mode
npm run test:debug

# Then attach your debugger (VS Code, Chrome DevTools, etc.)
```

### VS Code Debug Configuration

Add to `.vscode/launch.json`:

```json
{
  "type": "node",
  "request": "launch",
  "name": "Jest Debug",
  "program": "${workspaceFolder}/node_modules/.bin/jest",
  "args": [
    "--runInBand",
    "--no-cache",
    "${file}"
  ],
  "console": "integratedTerminal",
  "internalConsoleOptions": "neverOpen"
}
```

### Verbose Output

```bash
# Run tests with verbose output
npm test -- --verbose

# Show console.log statements
npm test -- --silent=false
```

## Common Issues

### Issue: Tests are slow

**Solution:**
- Run tests in parallel: `npm test -- --maxWorkers=4`
- Mock expensive operations instead of using real implementations
- Use `beforeEach` cleanup to reset state efficiently

### Issue: Integration tests fail with database errors

**Solution:**
- Ensure test database exists and is accessible
- Check DATABASE_URL environment variable
- Run migrations: `npm run db:push`
- Reset database: `npm run db:push -- --force-reset`

### Issue: Tests fail due to timezone issues

**Solution:**
- Use UTC timezone in CI/CD: `TZ=UTC npm test`
- Use `zonedTimeToUtc` and `utcToZonedTime` consistently
- Mock `Date.now()` for time-sensitive tests

### Issue: Flaky tests (sometimes pass, sometimes fail)

**Solution:**
- Avoid testing exact timestamps, use ranges
- Clear all mocks in `afterEach` hooks
- Ensure tests don't depend on execution order
- Use `jest.setTimeout()` for async operations

## Best Practices

### 1. Test Independence
Each test should be completely independent and not rely on the state from other tests.

```typescript
beforeEach(async () => {
  // Reset mocks and state before each test
  prisma.resetMocks();
  jest.clearAllMocks();
});
```

### 2. Descriptive Test Names
Use clear, descriptive test names that explain what is being tested and the expected outcome.

```typescript
// Good
it('should reject booking when time slot conflicts with existing appointment', async () => {
  // ...
});

// Bad
it('should fail', async () => {
  // ...
});
```

### 3. Test Error Cases
Always test both success and failure scenarios.

```typescript
describe('createBooking', () => {
  describe('Happy Path', () => {
    // Success cases
  });

  describe('Validation Errors', () => {
    // Error cases
  });
});
```

### 4. Mock External Services
Never make real API calls to Stripe, SendGrid, etc. in tests.

```typescript
// Mock payment service
const mockPayments = new MockPaymentsService();
mockPayments.mockSuccessfulPaymentIntent();
```

### 5. Use Factories for Test Data
Use factories to create consistent test data and reduce duplication.

```typescript
const service = createTestService({
  durationMinutes: 30,
  requiresPayment: true
});
```

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
          POSTGRES_DB: schedly_test
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'

      - name: Install dependencies
        run: npm ci

      - name: Run migrations
        run: npm run db:push
        env:
          DATABASE_URL: postgresql://test:test@localhost:5432/schedly_test

      - name: Run tests
        run: npm run test:cov
        env:
          DATABASE_URL: postgresql://test:test@localhost:5432/schedly_test

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/lcov.info
```

## Additional Resources

- [Jest Documentation](https://jestjs.io/)
- [Testing NestJS Applications](https://docs.nestjs.com/fundamentals/testing)
- [Prisma Testing Guide](https://www.prisma.io/docs/guides/testing)
- [Testing Best Practices](https://testingjavascript.com/)

## Support

If you encounter issues with the test suite:

1. Check the Common Issues section above
2. Ensure all dependencies are up to date: `npm install`
3. Reset your test database: `npm run db:push -- --force-reset`
4. Clear Jest cache: `npm test -- --clearCache`
5. Run tests with verbose output: `npm test -- --verbose`
