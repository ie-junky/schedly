# Quick Start Guide - Schedly Tests

## Setup (First Time Only)

### Option 1: Using Docker (Recommended)

```bash
# Start test database
docker-compose -f docker-compose.test.yml up -d

# Wait for database to be ready
sleep 5

# Set environment variable
export DATABASE_URL="postgresql://test:test@localhost:5433/schedly_test"

# Run migrations
npm run db:push

# Generate Prisma client
npm run db:generate
```

### Option 2: Using Script

```bash
# Run the setup script (will create database and run migrations)
./scripts/setup-test-db.sh

# Or with custom settings
POSTGRES_USER=myuser POSTGRES_PASSWORD=mypass ./scripts/setup-test-db.sh
```

### Option 3: Manual Setup

```bash
# Create database
createdb schedly_test

# Set environment variable
export DATABASE_URL="postgresql://localhost:5432/schedly_test"

# Run migrations
npm run db:push
```

## Running Tests

### All Tests
```bash
npm test                    # Run all unit tests
npm run test:watch         # Watch mode (auto-rerun on changes)
npm run test:cov           # Generate coverage report
```

### Specific Test Suites
```bash
# Run booking transaction tests only
npm test -- booking.transaction.spec

# Run availability calculator tests only
npm test -- availability.calculator.spec

# Run integration tests
npm run test:e2e
```

### Test a Specific Function
```bash
# Run tests matching a pattern
npm test -- --testNamePattern="should create booking"

# Run a single test file
npm test -- src/modules/bookings/__tests__/booking.transaction.spec.ts
```

## Debugging Tests

```bash
# Run in debug mode
npm run test:debug

# Then attach debugger:
# - VS Code: Open "Run and Debug" panel, select "Jest Debug"
# - Chrome: Open chrome://inspect
```

## Common Commands

```bash
# Clean up and start fresh
npm test -- --clearCache
rm -rf coverage
npm test

# Run with verbose output
npm test -- --verbose

# Run tests in sequence (not parallel)
npm test -- --runInBand

# Update snapshots (if using)
npm test -- --updateSnapshot
```

## Environment Variables

```bash
# Minimal setup
export DATABASE_URL="postgresql://test:test@localhost:5433/schedly_test"

# Full setup (optional for payment/notification tests)
export DATABASE_URL="postgresql://test:test@localhost:5433/schedly_test"
export STRIPE_SECRET_KEY="sk_test_..."
export SENDGRID_API_KEY="SG...."
export NODE_ENV="test"
```

## Docker Management

```bash
# Start test database
docker-compose -f docker-compose.test.yml up -d

# Stop test database
docker-compose -f docker-compose.test.yml down

# Stop and remove all data
docker-compose -f docker-compose.test.yml down -v

# View logs
docker-compose -f docker-compose.test.yml logs -f

# Connect to database
docker exec -it schedly-test-db psql -U test -d schedly_test
```

## Reset Test Database

```bash
# Option 1: Using Prisma
npm run db:push -- --force-reset

# Option 2: Using Docker
docker-compose -f docker-compose.test.yml down -v
docker-compose -f docker-compose.test.yml up -d
npm run db:push
```

## Troubleshooting

### Tests fail with "Cannot connect to database"
```bash
# Check if PostgreSQL is running
docker-compose -f docker-compose.test.yml ps

# Or for local PostgreSQL
pg_isready

# Verify DATABASE_URL
echo $DATABASE_URL
```

### Tests fail with "relation does not exist"
```bash
# Run migrations
npm run db:push
```

### Tests are slow
```bash
# Run with more workers
npm test -- --maxWorkers=4

# Or run specific tests only
npm test -- booking.transaction
```

### Jest cache issues
```bash
# Clear Jest cache
npm test -- --clearCache

# Or manually
rm -rf node_modules/.cache/jest
```

## Pre-commit Checklist

Before committing code with test changes:

```bash
# 1. Run all tests
npm test

# 2. Check coverage
npm run test:cov

# 3. Run integration tests
npm run test:e2e

# 4. Lint code
npm run lint

# 5. Verify everything passes
npm run build
```

## Coverage Goals

Aim for these coverage thresholds:

- **Statements:** 80%+
- **Branches:** 75%+
- **Functions:** 80%+
- **Lines:** 80%+

Critical paths (booking, payments, availability) should have 95%+ coverage.

## Quick Test Examples

### Test a new feature
```typescript
describe('MyNewFeature', () => {
  it('should do something', async () => {
    // Arrange
    const input = createTestData();

    // Act
    const result = await myFunction(input);

    // Assert
    expect(result).toBeDefined();
  });
});
```

### Test error handling
```typescript
it('should throw error on invalid input', async () => {
  await expect(
    myFunction(invalidInput)
  ).rejects.toThrow('Expected error message');
});
```

### Test with mocks
```typescript
const mockService = new MockPaymentsService();
mockService.mockSuccessfulPaymentIntent();

const result = await bookingTransaction.createBooking(dto);

expect(mockService.createPaymentIntent).toHaveBeenCalledWith(
  expect.objectContaining({ amount: 100 })
);
```

## Resources

- Full documentation: [TEST_README.md](../TEST_README.md)
- Jest docs: https://jestjs.io/
- NestJS testing: https://docs.nestjs.com/fundamentals/testing
- Prisma testing: https://www.prisma.io/docs/guides/testing
