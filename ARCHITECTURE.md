# Schedly System Architecture

## Executive Summary

Schedly is a modern meeting booking system designed with a modular monolith architecture that can evolve into microservices as needed. This document outlines a pragmatic, scalable approach that prioritizes rapid development while maintaining architectural flexibility.

## 1. Technology Stack Recommendation

### Backend Stack
- **Primary Language**: TypeScript/Node.js
  - Rich ecosystem for integrations (calendars, payments, communications)
  - Excellent async handling for I/O-heavy operations
  - Shared type definitions between frontend and backend
  - Strong community support for scheduling libraries

- **Framework**: NestJS
  - Enterprise-grade structure with dependency injection
  - Built-in support for microservices migration path
  - Excellent TypeScript support
  - Modular architecture out of the box

- **API Layer**:
  - REST for public API (simplicity for integrations)
  - GraphQL for internal frontend (efficient data fetching)
  - WebSockets for real-time availability updates

### Frontend Stack
- **Framework**: Next.js 14+ with React
  - Server-side rendering for SEO (public booking pages)
  - App Router for better performance
  - Built-in API routes for BFF pattern
  - Excellent TypeScript support

- **State Management**: TanStack Query + Zustand
  - TanStack Query for server state
  - Zustand for client state (booking flow, UI state)

- **UI Components**: Radix UI + Tailwind CSS
  - Accessible components out of the box
  - Highly customizable for white-labeling

### Data Layer
- **Primary Database**: PostgreSQL
  - ACID compliance for booking transactions
  - Strong consistency for availability checks
  - Excellent JSON support for flexible form data
  - Row-level locking for concurrent bookings

- **Cache Layer**: Redis
  - Session management
  - Availability cache
  - Rate limiting
  - Real-time booking locks

- **Search**: PostgreSQL full-text search initially
  - Migrate to Elasticsearch if needed

### Infrastructure & Services
- **Message Queue**: BullMQ (Redis-based)
  - Simple setup and maintenance
  - Reliable job processing
  - Good Node.js integration

- **Authentication**:
  - Supabase Auth or Auth0
  - Handles OAuth, magic links, passwords
  - Built-in user management

- **Payment Processing**:
  - Stripe (primary)
  - PayPal (secondary)

- **Communications**:
  - SendGrid for transactional emails
  - Twilio for SMS
  - Resend as backup email provider

- **Calendar Integration**:
  - Google Calendar API
  - Microsoft Graph API (Outlook)
  - CalDAV for Apple Calendar

- **Monitoring**:
  - Sentry for error tracking
  - Datadog/New Relic for APM
  - PostgreSQL pg_stat_statements for query monitoring

## 2. System Architecture

### Architecture Pattern: Modular Monolith

Starting with a modular monolith provides the best balance:
- Fast initial development
- Clear module boundaries for future extraction
- Shared database with logical separation
- Single deployment initially, microservices-ready

### Core Modules

```
┌─────────────────────────────────────────────────────────┐
│                     API Gateway                         │
│              (REST / GraphQL / WebSocket)               │
└─────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────┐
│                    Application Layer                    │
├──────────────┬──────────────┬──────────────┬───────────┤
│   Booking    │  Calendar    │   Payment    │   Comm    │
│   Module     │   Module     │   Module     │  Module   │
├──────────────┼──────────────┼──────────────┼───────────┤
│              │              │              │           │
│  - Create    │ - Sync       │ - Process   │ - Email   │
│  - Modify    │ - Check      │ - Refund    │ - SMS     │
│  - Cancel    │ - Update     │ - Store     │ - Push    │
│  - Search    │ - Block      │ - Validate  │ - Queue   │
└──────────────┴──────────────┴──────────────┴───────────┘
                              │
┌─────────────────────────────────────────────────────────┐
│                     Domain Layer                        │
├──────────────┬──────────────┬──────────────┬───────────┤
│ Appointment  │   Provider   │   Client     │  Service  │
│   Entity     │    Entity    │   Entity     │  Entity   │
└──────────────┴──────────────┴──────────────┴───────────┘
                              │
┌─────────────────────────────────────────────────────────┐
│                 Infrastructure Layer                    │
├────────────┬─────────────┬──────────────┬──────────────┤
│ PostgreSQL │    Redis    │   BullMQ     │  External    │
│            │             │              │   APIs       │
└────────────┴─────────────┴──────────────┴──────────────┘
```

### Module Responsibilities

**Booking Module**
- Appointment CRUD operations
- Availability calculation
- Conflict resolution
- Booking rules enforcement
- Waitlist management

**Calendar Module**
- External calendar synchronization
- Availability management
- Time zone handling
- Recurring availability patterns
- Holiday/blackout dates

**Payment Module**
- Payment processing
- Refund handling
- Invoice generation
- Payment method storage
- Subscription management

**Communication Module**
- Email/SMS dispatching
- Template management
- Notification preferences
- Reminder scheduling
- Event-driven messaging

**User Module**
- Authentication/authorization
- Profile management
- Preferences
- Multi-tenancy support

### API Design Approach

**REST API** - Public facing, versioned
```
/api/v1/appointments
/api/v1/providers/{id}/availability
/api/v1/bookings
/api/v1/services
```

**GraphQL** - Internal frontend
```graphql
type Query {
  availability(
    providerId: ID!
    serviceId: ID!
    startDate: DateTime!
    endDate: DateTime!
  ): [TimeSlot!]!

  appointments(
    filter: AppointmentFilter
    pagination: PaginationInput
  ): AppointmentConnection!
}

type Mutation {
  createBooking(input: CreateBookingInput!): Booking!
  cancelBooking(id: ID!, reason: String): Booking!
}

type Subscription {
  availabilityUpdated(providerId: ID!): [TimeSlot!]!
}
```

## 3. Database Schema Design

### Core Entities

```sql
-- Users & Authentication
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    timezone VARCHAR(50) DEFAULT 'UTC',
    locale VARCHAR(10) DEFAULT 'en',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Organizations (Multi-tenancy)
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Service Providers (Staff)
CREATE TABLE providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    organization_id UUID REFERENCES organizations(id),
    display_name VARCHAR(255),
    bio TEXT,
    avatar_url VARCHAR(500),
    settings JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Services/Appointment Types
CREATE TABLE services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    duration_minutes INTEGER NOT NULL,
    buffer_before_minutes INTEGER DEFAULT 0,
    buffer_after_minutes INTEGER DEFAULT 0,
    price DECIMAL(10, 2),
    currency VARCHAR(3) DEFAULT 'USD',
    max_advance_days INTEGER DEFAULT 365,
    min_advance_hours INTEGER DEFAULT 24,
    cancellation_hours INTEGER DEFAULT 24,
    requires_payment BOOLEAN DEFAULT false,
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Provider-Service associations
CREATE TABLE provider_services (
    provider_id UUID REFERENCES providers(id),
    service_id UUID REFERENCES services(id),
    custom_duration INTEGER,
    custom_price DECIMAL(10, 2),
    PRIMARY KEY (provider_id, service_id)
);

-- Appointments
CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id),
    provider_id UUID REFERENCES providers(id),
    client_id UUID REFERENCES users(id),
    service_id UUID REFERENCES services(id),
    status VARCHAR(20) NOT NULL, -- scheduled, confirmed, cancelled, completed, no-show
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    timezone VARCHAR(50) NOT NULL,
    location_type VARCHAR(20), -- in-person, video, phone
    location_details JSONB,
    notes TEXT,
    internal_notes TEXT,
    cancellation_reason TEXT,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    cancelled_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    -- Optimistic locking
    version INTEGER DEFAULT 1,

    -- Prevent double booking with exclusion constraint
    EXCLUDE USING gist (
        provider_id WITH =,
        tstzrange(start_time, end_time) WITH &&
    ) WHERE (status NOT IN ('cancelled', 'no-show'))
);

-- Availability Rules
CREATE TABLE availability_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID REFERENCES providers(id),
    rule_type VARCHAR(20) NOT NULL, -- weekly, date-specific, date-range
    day_of_week INTEGER, -- 0-6 for weekly rules
    start_date DATE,
    end_date DATE,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    is_available BOOLEAN DEFAULT true, -- false for blackout periods
    timezone VARCHAR(50) NOT NULL,
    priority INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Calendar Integrations
CREATE TABLE calendar_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID REFERENCES providers(id),
    calendar_type VARCHAR(20) NOT NULL, -- google, outlook, apple
    calendar_id VARCHAR(255) NOT NULL,
    access_token TEXT,
    refresh_token TEXT,
    sync_token VARCHAR(255),
    last_synced_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- External Calendar Events (for conflict checking)
CREATE TABLE external_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    calendar_connection_id UUID REFERENCES calendar_connections(id),
    external_id VARCHAR(255) NOT NULL,
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    is_busy BOOLEAN DEFAULT true,
    last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(calendar_connection_id, external_id)
);

-- Payments
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID REFERENCES appointments(id),
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    status VARCHAR(20) NOT NULL, -- pending, completed, failed, refunded
    payment_method VARCHAR(20), -- card, paypal, cash
    processor VARCHAR(20), -- stripe, paypal
    processor_payment_id VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Notification Queue
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID REFERENCES appointments(id),
    recipient_id UUID REFERENCES users(id),
    type VARCHAR(30) NOT NULL, -- confirmation, reminder, cancellation
    channel VARCHAR(20) NOT NULL, -- email, sms, push
    scheduled_for TIMESTAMP WITH TIME ZONE NOT NULL,
    sent_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(20) DEFAULT 'pending', -- pending, sent, failed, cancelled
    attempts INTEGER DEFAULT 0,
    last_error TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_appointments_provider_time ON appointments(provider_id, start_time);
CREATE INDEX idx_appointments_client ON appointments(client_id);
CREATE INDEX idx_appointments_status ON appointments(status);
CREATE INDEX idx_availability_rules_provider ON availability_rules(provider_id);
CREATE INDEX idx_external_events_time ON external_events(calendar_connection_id, start_time, end_time);
CREATE INDEX idx_notifications_scheduled ON notifications(scheduled_for) WHERE status = 'pending';
```

## 4. Key Technical Implementations

### Calendar Synchronization Strategy

```typescript
// Calendar Sync Architecture
class CalendarSyncService {
  async syncProviderCalendars(providerId: string) {
    // 1. Fetch all active calendar connections
    const connections = await this.getActiveConnections(providerId);

    // 2. For each connection, sync in parallel
    await Promise.all(connections.map(conn =>
      this.syncCalendar(conn)
    ));

    // 3. Invalidate availability cache
    await this.cacheService.invalidateAvailability(providerId);
  }

  private async syncCalendar(connection: CalendarConnection) {
    // Use sync token for incremental updates
    const events = await this.calendarAdapter.getEvents({
      calendarId: connection.calendarId,
      syncToken: connection.syncToken,
      timeMin: new Date(),
      timeMax: addMonths(new Date(), 3) // 3 month window
    });

    // Bulk upsert with conflict resolution
    await this.db.transaction(async (trx) => {
      await this.upsertExternalEvents(trx, events);
      await this.updateSyncToken(trx, connection, events.syncToken);
    });
  }
}
```

### Double-Booking Prevention

```typescript
// Multi-layer protection against double bookings

// Layer 1: Pessimistic locking during booking creation
class BookingService {
  async createBooking(input: CreateBookingInput): Promise<Booking> {
    return await this.db.transaction(async (trx) => {
      // 1. Acquire lock on the time slot
      const lockKey = `booking:${input.providerId}:${input.startTime}`;
      const lock = await this.redis.set(
        lockKey,
        'locked',
        'PX', 30000, // 30 second TTL
        'NX' // Only set if not exists
      );

      if (!lock) {
        throw new ConflictException('Time slot is being booked');
      }

      try {
        // 2. Check availability with row-level locking
        const isAvailable = await this.checkAvailability(trx, input);

        if (!isAvailable) {
          throw new ConflictException('Time slot not available');
        }

        // 3. Create appointment (DB constraint as final guard)
        const appointment = await this.createAppointment(trx, input);

        // 4. Update external calendars
        await this.calendarService.blockTimeSlot(appointment);

        return appointment;
      } finally {
        await this.redis.del(lockKey);
      }
    });
  }

  private async checkAvailability(
    trx: Transaction,
    input: CreateBookingInput
  ): Promise<boolean> {
    // Check for conflicts with FOR UPDATE lock
    const conflicts = await trx('appointments')
      .where('provider_id', input.providerId)
      .where('status', 'NOT IN', ['cancelled', 'no-show'])
      .whereRaw(
        'tstzrange(start_time, end_time) && tstzrange(?, ?)',
        [input.startTime, input.endTime]
      )
      .forUpdate()
      .first();

    return !conflicts;
  }
}
```

### Time Zone Handling

```typescript
// Centralized timezone management
class TimeZoneService {
  // Always store in UTC, convert at boundaries
  async getProviderAvailability(
    providerId: string,
    date: Date,
    clientTimezone: string
  ): Promise<TimeSlot[]> {
    const provider = await this.getProvider(providerId);

    // Get rules in provider's timezone
    const rules = await this.getAvailabilityRules(
      providerId,
      date,
      provider.timezone
    );

    // Convert to UTC for calculations
    const utcSlots = this.calculateSlots(rules, date);

    // Check conflicts in UTC
    const availableSlots = await this.filterConflicts(utcSlots);

    // Convert to client timezone for display
    return this.convertSlotsToTimezone(availableSlots, clientTimezone);
  }

  // Use date-fns-tz for timezone operations
  private convertToTimezone(date: Date, from: string, to: string): Date {
    return utcToZonedTime(
      zonedTimeToUtc(date, from),
      to
    );
  }
}
```

### Fast Availability Checking

```typescript
// Hybrid approach: Cache + Real-time verification
class AvailabilityService {
  async getAvailableSlots(
    providerId: string,
    serviceId: string,
    startDate: Date,
    endDate: Date
  ): Promise<TimeSlot[]> {
    const cacheKey = `availability:${providerId}:${serviceId}:${startDate}:${endDate}`;

    // 1. Try cache first
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // 2. Calculate availability
    const slots = await this.calculateAvailability(
      providerId,
      serviceId,
      startDate,
      endDate
    );

    // 3. Cache with short TTL (5 minutes)
    await this.redis.setex(cacheKey, 300, JSON.stringify(slots));

    return slots;
  }

  private async calculateAvailability(
    providerId: string,
    serviceId: string,
    startDate: Date,
    endDate: Date
  ): Promise<TimeSlot[]> {
    // Parallel fetch all required data
    const [rules, appointments, externalEvents, service] = await Promise.all([
      this.getAvailabilityRules(providerId, startDate, endDate),
      this.getExistingAppointments(providerId, startDate, endDate),
      this.getExternalEvents(providerId, startDate, endDate),
      this.getService(serviceId)
    ]);

    // Generate potential slots based on rules
    const potentialSlots = this.generateSlots(
      rules,
      startDate,
      endDate,
      service.duration
    );

    // Filter out conflicts
    return this.filterConflicts(
      potentialSlots,
      appointments,
      externalEvents
    );
  }
}
```

### Notification System

```typescript
// Event-driven notification system
class NotificationOrchestrator {
  // Triggered by domain events
  @OnEvent('appointment.created')
  async handleAppointmentCreated(event: AppointmentCreatedEvent) {
    const { appointment } = event;

    // Schedule notifications based on preferences
    const notifications = [
      // Immediate confirmation
      {
        type: 'confirmation',
        scheduledFor: new Date(),
        channels: ['email']
      },
      // Reminder 24 hours before
      {
        type: 'reminder',
        scheduledFor: subHours(appointment.startTime, 24),
        channels: ['email', 'sms']
      },
      // Reminder 1 hour before
      {
        type: 'reminder',
        scheduledFor: subHours(appointment.startTime, 1),
        channels: ['sms']
      }
    ];

    // Queue notifications
    for (const notification of notifications) {
      await this.notificationQueue.add('send-notification', {
        appointmentId: appointment.id,
        ...notification
      }, {
        delay: notification.scheduledFor.getTime() - Date.now()
      });
    }
  }

  // Process notifications
  @Process('send-notification')
  async processNotification(job: Job<NotificationData>) {
    const { appointmentId, type, channels } = job.data;

    // Verify appointment still valid
    const appointment = await this.getAppointment(appointmentId);
    if (appointment.status === 'cancelled') {
      return;
    }

    // Send through each channel
    await Promise.all(channels.map(channel =>
      this.sendNotification(appointment, type, channel)
    ));
  }
}
```

## 5. Scalability & Performance Strategies

### Caching Strategy

```typescript
// Multi-layer caching approach
class CacheStrategy {
  // L1: Application memory cache (Node.js)
  private memoryCache = new LRUCache<string, any>({
    max: 1000,
    ttl: 60000 // 1 minute
  });

  // L2: Redis cache
  private redisCache: Redis;

  // L3: PostgreSQL materialized views

  async get<T>(key: string, factory: () => Promise<T>): Promise<T> {
    // Check L1
    const l1Result = this.memoryCache.get(key);
    if (l1Result) return l1Result;

    // Check L2
    const l2Result = await this.redisCache.get(key);
    if (l2Result) {
      const parsed = JSON.parse(l2Result);
      this.memoryCache.set(key, parsed);
      return parsed;
    }

    // Compute and cache
    const result = await factory();
    await this.set(key, result);
    return result;
  }
}

// Cache warming for hot paths
class CacheWarmer {
  @Cron('0 */15 * * * *') // Every 15 minutes
  async warmAvailabilityCache() {
    const providers = await this.getActiveProviders();

    for (const provider of providers) {
      // Pre-calculate next 7 days of availability
      await this.availabilityService.precalculateAvailability(
        provider.id,
        new Date(),
        addDays(new Date(), 7)
      );
    }
  }
}
```

### Database Optimization

```sql
-- Partitioning for appointments table
CREATE TABLE appointments_2024_q1 PARTITION OF appointments
    FOR VALUES FROM ('2024-01-01') TO ('2024-04-01');

CREATE TABLE appointments_2024_q2 PARTITION OF appointments
    FOR VALUES FROM ('2024-04-01') TO ('2024-07-01');

-- Partial indexes for common queries
CREATE INDEX idx_upcoming_appointments
    ON appointments(provider_id, start_time)
    WHERE status IN ('scheduled', 'confirmed')
    AND start_time > NOW();

-- Materialized view for provider statistics
CREATE MATERIALIZED VIEW provider_stats AS
SELECT
    provider_id,
    COUNT(*) FILTER (WHERE status = 'completed') as completed_count,
    COUNT(*) FILTER (WHERE status = 'no-show') as no_show_count,
    AVG(EXTRACT(EPOCH FROM (end_time - start_time))/60) as avg_duration_minutes,
    DATE(start_time) as date
FROM appointments
WHERE start_time > NOW() - INTERVAL '90 days'
GROUP BY provider_id, DATE(start_time);

CREATE UNIQUE INDEX ON provider_stats(provider_id, date);
```

### Connection Pooling & Query Optimization

```typescript
// Database connection configuration
const dbConfig = {
  pool: {
    min: 2,
    max: 20,
    acquireTimeoutMillis: 30000,
    idleTimeoutMillis: 30000,
    reapIntervalMillis: 1000,
  },
  // Enable query result caching
  resultCache: {
    duration: 5000, // 5 seconds
  }
};

// Query optimization with DataLoader
class AppointmentLoader extends DataLoader<string, Appointment> {
  constructor(private db: Database) {
    super(async (ids: string[]) => {
      const appointments = await this.db('appointments')
        .whereIn('id', ids);

      const appointmentMap = new Map(
        appointments.map(a => [a.id, a])
      );

      return ids.map(id => appointmentMap.get(id));
    });
  }
}
```

### Handling Concurrent Booking Loads

```typescript
// Rate limiting and queue management
class BookingRateLimiter {
  async checkRateLimit(clientId: string): Promise<boolean> {
    const key = `rate:${clientId}`;
    const current = await this.redis.incr(key);

    if (current === 1) {
      await this.redis.expire(key, 60); // 1 minute window
    }

    return current <= 10; // Max 10 bookings per minute
  }
}

// Circuit breaker for external services
class CalendarServiceCircuitBreaker {
  private breaker = new CircuitBreaker(
    this.calendarSync.bind(this),
    {
      timeout: 5000,
      errorThresholdPercentage: 50,
      resetTimeout: 30000
    }
  );

  async sync(providerId: string) {
    try {
      return await this.breaker.fire(providerId);
    } catch (error) {
      // Fallback to cached data
      return this.getCachedAvailability(providerId);
    }
  }
}
```

## 6. MVP Scope Recommendation

### Phase 1: Core Booking (Weeks 1-6)
✅ **Essential Features**
- User registration/login (email + password)
- Single provider setup
- Basic service types (fixed duration, single timezone)
- Simple availability rules (weekly recurring)
- Book/Cancel appointments (no rescheduling)
- Email confirmations only
- Basic admin dashboard

**Tech Stack Simplification**
- PostgreSQL only (no Redis initially)
- REST API only (skip GraphQL)
- Server-side rendered pages (Next.js)
- Stripe for payments (single integration)

### Phase 2: Enhanced Scheduling (Weeks 7-10)
✅ **Features**
- Multiple providers
- Google Calendar sync (read-only)
- SMS reminders (Twilio)
- Rescheduling capability
- Time zone support
- Basic reporting

**Tech Additions**
- Redis for caching
- BullMQ for job processing
- Basic WebSocket for live availability

### Phase 3: Full Platform (Weeks 11-16)
✅ **Features**
- Two-way calendar sync
- Multiple locations
- Recurring appointments
- Waiting lists
- Custom intake forms
- Payment deposits/packages
- White-label customization

**Tech Additions**
- GraphQL for complex queries
- Elasticsearch for search
- CDN for static assets
- Advanced monitoring

## 7. Development Priorities

### Immediate Actions (Week 1)
1. Set up monorepo with NX or Turborepo
2. Configure PostgreSQL with migrations (Prisma/TypeORM)
3. Implement authentication with Supabase Auth
4. Create basic booking flow UI
5. Set up CI/CD pipeline

### Critical Path Items
1. **Availability Engine** - Core algorithm must be bulletproof
2. **Booking Transaction** - Must handle edge cases perfectly
3. **Calendar Sync** - Critical for adoption
4. **Payment Processing** - Must be PCI compliant
5. **Notification System** - Key for user experience

### Technical Debt to Avoid
- ❌ Don't skip database migrations
- ❌ Don't hardcode timezone assumptions
- ❌ Don't ignore idempotency in payments
- ❌ Don't skip integration tests for booking flow
- ❌ Don't assume sequential processing

## 8. Security Considerations

### Authentication & Authorization
```typescript
// Role-based access control
enum Role {
  SUPER_ADMIN = 'super_admin',
  ORG_ADMIN = 'org_admin',
  PROVIDER = 'provider',
  CLIENT = 'client'
}

// JWT token structure
interface JWTPayload {
  sub: string; // user id
  org: string; // organization id
  roles: Role[];
  iat: number;
  exp: number;
}

// Row-level security in PostgreSQL
CREATE POLICY appointment_access ON appointments
  FOR ALL
  USING (
    auth.uid() = client_id OR
    auth.uid() IN (
      SELECT user_id FROM providers WHERE id = provider_id
    ) OR
    auth.has_role('org_admin')
  );
```

### Data Protection
- Encrypt PII at rest (pgcrypto)
- Use vault for API keys (HashiCorp Vault or AWS Secrets Manager)
- Implement audit logging for sensitive operations
- GDPR compliance with data export/deletion

### API Security
- Rate limiting per endpoint
- CORS configuration for booking widgets
- API key authentication for integrations
- Webhook signature verification

## 9. Monitoring & Observability

### Key Metrics to Track
```typescript
// Business metrics
- Bookings per day/hour
- Conversion rate (views to bookings)
- No-show rate
- Average booking lead time
- Provider utilization rate

// Technical metrics
- API response times (p50, p95, p99)
- Database query performance
- Cache hit rates
- Calendar sync latency
- Payment success rate
- Email/SMS delivery rate

// Alerts
- Booking failures > 1%
- Calendar sync failures
- Payment processing errors
- Database connection pool exhaustion
- High memory/CPU usage
```

## 10. Migration & Evolution Path

### From Monolith to Microservices
When to consider extraction:
- When team size > 20 developers
- When deployment frequency needs to vary by module
- When scaling requirements differ significantly

First candidates for extraction:
1. **Notification Service** - Clear boundaries, async nature
2. **Calendar Sync Service** - Heavy I/O, independent scaling
3. **Payment Service** - Compliance isolation
4. **Reporting/Analytics** - Different data access patterns

### Database Evolution
```sql
-- Start with single database
-- Move to logical separation
CREATE SCHEMA booking;
CREATE SCHEMA calendar;
CREATE SCHEMA payment;

-- Eventually physical separation
-- Use foreign data wrappers for cross-database joins
```

## Conclusion

This architecture provides a solid foundation for Schedly that:
- Enables rapid MVP development (6-8 weeks)
- Scales to handle thousands of bookings per day
- Maintains data consistency and prevents double-bookings
- Provides excellent user experience with real-time updates
- Allows gradual evolution to microservices as needed

The modular monolith approach with clear boundaries ensures you can move fast initially while maintaining the flexibility to scale and evolve the architecture as your business grows.

Key success factors:
1. Start simple, iterate based on real usage
2. Invest heavily in the booking transaction integrity
3. Cache aggressively but invalidate correctly
4. Monitor everything from day one
5. Keep the architecture boring and proven

This design balances pragmatism with scalability, allowing Schedly to compete effectively in the scheduling platform market while maintaining development velocity and system reliability.