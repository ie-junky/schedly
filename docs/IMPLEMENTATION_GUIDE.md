# Schedly Implementation Guide

## Project Structure

```
schedly/
├── apps/
│   ├── api/                    # NestJS Backend
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── booking/
│   │   │   │   │   ├── booking.controller.ts
│   │   │   │   │   ├── booking.service.ts
│   │   │   │   │   ├── booking.module.ts
│   │   │   │   │   ├── entities/
│   │   │   │   │   ├── dto/
│   │   │   │   │   └── guards/
│   │   │   │   ├── calendar/
│   │   │   │   ├── payment/
│   │   │   │   ├── notification/
│   │   │   │   └── user/
│   │   │   ├── common/
│   │   │   │   ├── database/
│   │   │   │   ├── cache/
│   │   │   │   ├── queue/
│   │   │   │   └── guards/
│   │   │   └── main.ts
│   │   └── test/
│   ├── web/                    # Next.js Frontend
│   │   ├── app/
│   │   │   ├── (auth)/
│   │   │   ├── (dashboard)/
│   │   │   ├── booking/
│   │   │   └── api/
│   │   ├── components/
│   │   ├── lib/
│   │   └── styles/
│   └── admin/                  # Admin Dashboard
├── packages/
│   ├── shared/                 # Shared types & utilities
│   ├── database/              # Database schemas & migrations
│   └── ui/                    # Shared UI components
├── docker/
│   ├── development/
│   └── production/
├── scripts/
│   ├── setup.sh
│   └── migrate.sh
└── docs/
```

## Environment Setup

### Development Environment Variables

```bash
# .env.development
NODE_ENV=development

# Database
DATABASE_URL=postgresql://schedly:password@localhost:5432/schedly_dev
DATABASE_POOL_MIN=2
DATABASE_POOL_MAX=10

# Redis
REDIS_URL=redis://localhost:6379
REDIS_PASSWORD=

# Authentication
JWT_SECRET=your-secret-key-here
JWT_EXPIRES_IN=7d
REFRESH_TOKEN_EXPIRES_IN=30d

# Supabase Auth (or Auth0)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_KEY=your-service-key

# Stripe
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PUBLISHABLE_KEY=pk_test_...

# SendGrid
SENDGRID_API_KEY=SG...
SENDGRID_FROM_EMAIL=noreply@schedly.com
SENDGRID_FROM_NAME=Schedly

# Twilio
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=+1234567890

# Google Calendar
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback

# Microsoft Calendar
MICROSOFT_CLIENT_ID=...
MICROSOFT_CLIENT_SECRET=...
MICROSOFT_REDIRECT_URI=http://localhost:3000/api/auth/microsoft/callback

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WS_URL=ws://localhost:3001

# Monitoring
SENTRY_DSN=https://...@sentry.io/...
```

## Docker Compose Setup

```yaml
# docker-compose.yml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: schedly_dev
      POSTGRES_USER: schedly
      POSTGRES_PASSWORD: password
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./scripts/init-db.sql:/docker-entrypoint-initdb.d/init.sql

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

  mailhog:
    image: mailhog/mailhog
    ports:
      - "1025:1025"  # SMTP
      - "8025:8025"  # Web UI

volumes:
  postgres_data:
  redis_data:
```

## Critical Implementation Details

### 1. Booking Transaction Implementation

```typescript
// apps/api/src/modules/booking/booking.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Connection, QueryRunner } from 'typeorm';
import { InjectRedis } from '@liaoliaots/nestjs-redis';
import { Redis } from 'ioredis';

@Injectable()
export class BookingService {
  constructor(
    @InjectRepository(Appointment)
    private appointmentRepo: Repository<Appointment>,
    private connection: Connection,
    @InjectRedis() private redis: Redis,
  ) {}

  async createBooking(dto: CreateBookingDto): Promise<Appointment> {
    // Start a database transaction
    const queryRunner = this.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction('SERIALIZABLE');

    try {
      // 1. Acquire distributed lock
      const lockKey = `booking:${dto.providerId}:${dto.startTime.toISOString()}`;
      const lockId = crypto.randomUUID();

      const acquired = await this.acquireLock(lockKey, lockId, 30000);
      if (!acquired) {
        throw new ConflictException('Another booking is in progress for this slot');
      }

      try {
        // 2. Verify availability with row-level locking
        const conflicts = await queryRunner.manager
          .createQueryBuilder(Appointment, 'appointment')
          .where('appointment.providerId = :providerId', { providerId: dto.providerId })
          .andWhere('appointment.status NOT IN (:...statuses)', {
            statuses: ['cancelled', 'no_show']
          })
          .andWhere(
            `tstzrange(appointment.start_time, appointment.end_time) && tstzrange(:start, :end)`,
            { start: dto.startTime, end: dto.endTime }
          )
          .setLock('pessimistic_write')
          .getOne();

        if (conflicts) {
          throw new ConflictException('Time slot is not available');
        }

        // 3. Check external calendar conflicts
        const externalConflicts = await this.checkExternalCalendars(
          dto.providerId,
          dto.startTime,
          dto.endTime,
          queryRunner
        );

        if (externalConflicts) {
          throw new ConflictException('Provider has external calendar conflict');
        }

        // 4. Create the appointment
        const appointment = queryRunner.manager.create(Appointment, {
          ...dto,
          status: 'scheduled',
          confirmationCode: this.generateConfirmationCode(),
        });

        const savedAppointment = await queryRunner.manager.save(appointment);

        // 5. Create payment intent if required
        if (dto.serviceRequiresPayment) {
          await this.createPaymentIntent(savedAppointment, queryRunner);
        }

        // 6. Schedule notifications
        await this.scheduleNotifications(savedAppointment, queryRunner);

        // 7. Update external calendars
        await this.updateExternalCalendars(savedAppointment);

        // Commit the transaction
        await queryRunner.commitTransaction();

        // 8. Invalidate caches
        await this.invalidateAvailabilityCache(dto.providerId, dto.startTime);

        // 9. Emit events for real-time updates
        this.eventEmitter.emit('appointment.created', {
          appointment: savedAppointment,
        });

        return savedAppointment;
      } finally {
        // Always release the lock
        await this.releaseLock(lockKey, lockId);
      }
    } catch (error) {
      // Rollback on any error
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      // Clean up the query runner
      await queryRunner.release();
    }
  }

  private async acquireLock(
    key: string,
    value: string,
    ttl: number
  ): Promise<boolean> {
    const result = await this.redis.set(
      key,
      value,
      'PX',
      ttl,
      'NX'
    );
    return result === 'OK';
  }

  private async releaseLock(key: string, value: string): Promise<void> {
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    await this.redis.eval(script, 1, key, value);
  }
}
```

### 2. Availability Calculation Engine

```typescript
// apps/api/src/modules/calendar/availability.service.ts
import { Injectable } from '@nestjs/common';
import {
  startOfDay,
  endOfDay,
  addMinutes,
  isWithinInterval,
  format,
  parseISO
} from 'date-fns';
import { utcToZonedTime, zonedTimeToUtc } from 'date-fns-tz';

interface TimeSlot {
  start: Date;
  end: Date;
  available: boolean;
  providerId: string;
}

@Injectable()
export class AvailabilityService {
  async calculateAvailability(
    providerId: string,
    serviceId: string,
    startDate: Date,
    endDate: Date,
    timezone: string
  ): Promise<TimeSlot[]> {
    // 1. Get all required data in parallel
    const [
      provider,
      service,
      availabilityRules,
      appointments,
      externalEvents,
      blackoutDates
    ] = await Promise.all([
      this.providerService.findOne(providerId),
      this.serviceService.findOne(serviceId),
      this.getAvailabilityRules(providerId, startDate, endDate),
      this.getExistingAppointments(providerId, startDate, endDate),
      this.getExternalCalendarEvents(providerId, startDate, endDate),
      this.getBlackoutDates(providerId, startDate, endDate)
    ]);

    // 2. Generate base slots from availability rules
    const baseSlots = this.generateBaseSlots(
      availabilityRules,
      startDate,
      endDate,
      service.durationMinutes,
      service.bufferBeforeMinutes,
      service.bufferAfterMinutes,
      provider.timezone
    );

    // 3. Remove slots that conflict with existing appointments
    const afterAppointments = this.removeConflictingSlots(
      baseSlots,
      appointments,
      service.bufferBeforeMinutes,
      service.bufferAfterMinutes
    );

    // 4. Remove slots that conflict with external calendar events
    const afterExternal = this.removeConflictingSlots(
      afterAppointments,
      externalEvents,
      0,
      0
    );

    // 5. Remove blackout dates
    const afterBlackouts = this.removeBlackoutSlots(
      afterExternal,
      blackoutDates
    );

    // 6. Apply business rules (min/max advance booking)
    const finalSlots = this.applyBusinessRules(
      afterBlackouts,
      service.minAdvanceHours,
      service.maxAdvanceDays
    );

    // 7. Convert to requested timezone
    return this.convertSlotsToTimezone(finalSlots, timezone);
  }

  private generateBaseSlots(
    rules: AvailabilityRule[],
    startDate: Date,
    endDate: Date,
    slotDuration: number,
    bufferBefore: number,
    bufferAfter: number,
    providerTimezone: string
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];
    const totalDuration = slotDuration + bufferBefore + bufferAfter;

    // Iterate through each day
    let currentDate = startOfDay(startDate);
    while (currentDate <= endDate) {
      const dayOfWeek = currentDate.getDay();

      // Find rules for this day
      const dayRules = rules
        .filter(rule => {
          if (rule.ruleType === 'weekly') {
            return rule.dayOfWeek === dayOfWeek;
          }
          if (rule.ruleType === 'date-specific') {
            return isSameDay(rule.startDate, currentDate);
          }
          if (rule.ruleType === 'date-range') {
            return isWithinInterval(currentDate, {
              start: rule.startDate,
              end: rule.endDate
            });
          }
          return false;
        })
        .sort((a, b) => b.priority - a.priority); // Higher priority first

      // Generate slots for each rule
      for (const rule of dayRules) {
        if (!rule.isAvailable) continue;

        // Convert rule times to current date in provider timezone
        const ruleStart = zonedTimeToUtc(
          parseISO(`${format(currentDate, 'yyyy-MM-dd')}T${rule.startTime}`),
          providerTimezone
        );
        const ruleEnd = zonedTimeToUtc(
          parseISO(`${format(currentDate, 'yyyy-MM-dd')}T${rule.endTime}`),
          providerTimezone
        );

        // Generate slots within this rule's time range
        let slotStart = ruleStart;
        while (addMinutes(slotStart, slotDuration) <= ruleEnd) {
          slots.push({
            start: slotStart,
            end: addMinutes(slotStart, slotDuration),
            available: true,
            providerId: rule.providerId
          });
          slotStart = addMinutes(slotStart, totalDuration);
        }
      }

      currentDate = addDays(currentDate, 1);
    }

    return slots;
  }

  private removeConflictingSlots(
    slots: TimeSlot[],
    conflicts: Array<{ startTime: Date; endTime: Date }>,
    bufferBefore: number,
    bufferAfter: number
  ): TimeSlot[] {
    return slots.filter(slot => {
      return !conflicts.some(conflict => {
        const conflictStart = subMinutes(conflict.startTime, bufferBefore);
        const conflictEnd = addMinutes(conflict.endTime, bufferAfter);

        return (
          (slot.start >= conflictStart && slot.start < conflictEnd) ||
          (slot.end > conflictStart && slot.end <= conflictEnd) ||
          (slot.start <= conflictStart && slot.end >= conflictEnd)
        );
      });
    });
  }
}
```

### 3. Calendar Synchronization

```typescript
// apps/api/src/modules/calendar/calendar-sync.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { google } from 'googleapis';
import { Client } from '@microsoft/microsoft-graph-client';

@Injectable()
export class CalendarSyncService {
  private readonly logger = new Logger(CalendarSyncService.name);

  @Cron(CronExpression.EVERY_5_MINUTES)
  async syncAllCalendars() {
    const connections = await this.getActiveConnections();

    // Process in batches to avoid overwhelming external APIs
    const batchSize = 10;
    for (let i = 0; i < connections.length; i += batchSize) {
      const batch = connections.slice(i, i + batchSize);
      await Promise.all(
        batch.map(conn => this.syncCalendar(conn).catch(err => {
          this.logger.error(`Failed to sync calendar ${conn.id}`, err);
          this.handleSyncError(conn, err);
        }))
      );
    }
  }

  private async syncCalendar(connection: CalendarConnection) {
    switch (connection.calendarType) {
      case 'google':
        return this.syncGoogleCalendar(connection);
      case 'outlook':
        return this.syncOutlookCalendar(connection);
      case 'apple':
        return this.syncAppleCalendar(connection);
      default:
        throw new Error(`Unsupported calendar type: ${connection.calendarType}`);
    }
  }

  private async syncGoogleCalendar(connection: CalendarConnection) {
    // Initialize Google API client
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );

    oauth2Client.setCredentials({
      access_token: connection.accessToken,
      refresh_token: connection.refreshToken,
    });

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    try {
      // Fetch events with incremental sync
      const response = await calendar.events.list({
        calendarId: connection.calendarId || 'primary',
        timeMin: new Date().toISOString(),
        timeMax: addMonths(new Date(), 3).toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
        syncToken: connection.syncToken,
        maxResults: 2500,
      });

      const events = response.data.items || [];
      const newSyncToken = response.data.nextSyncToken;

      // Update events in database
      await this.db.transaction(async (trx) => {
        // Upsert events
        for (const event of events) {
          if (event.status === 'cancelled') {
            await trx('external_events')
              .where({
                calendar_connection_id: connection.id,
                external_id: event.id
              })
              .delete();
          } else {
            const eventData = {
              calendar_connection_id: connection.id,
              external_id: event.id,
              start_time: event.start?.dateTime || event.start?.date,
              end_time: event.end?.dateTime || event.end?.date,
              is_busy: event.transparency !== 'transparent',
              title: event.summary,
              last_synced_at: new Date()
            };

            await trx('external_events')
              .insert(eventData)
              .onConflict(['calendar_connection_id', 'external_id'])
              .merge();
          }
        }

        // Update sync token
        await trx('calendar_connections')
          .where('id', connection.id)
          .update({
            sync_token: newSyncToken,
            last_synced_at: new Date(),
            last_error: null,
            error_count: 0
          });
      });

      // Invalidate availability cache
      await this.cacheService.invalidateProviderAvailability(connection.providerId);

    } catch (error) {
      // Handle token refresh
      if (error.code === 401) {
        await this.refreshGoogleToken(connection);
        return this.syncGoogleCalendar(connection); // Retry with new token
      }
      throw error;
    }
  }

  async createExternalEvent(
    appointment: Appointment,
    connection: CalendarConnection
  ) {
    switch (connection.calendarType) {
      case 'google':
        return this.createGoogleEvent(appointment, connection);
      case 'outlook':
        return this.createOutlookEvent(appointment, connection);
      default:
        this.logger.warn(`Event creation not supported for ${connection.calendarType}`);
    }
  }

  private async createGoogleEvent(
    appointment: Appointment,
    connection: CalendarConnection
  ) {
    const oauth2Client = this.getGoogleClient(connection);
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    const event = {
      summary: `${appointment.service.name} - ${appointment.client.name}`,
      description: appointment.notes,
      start: {
        dateTime: appointment.startTime.toISOString(),
        timeZone: appointment.timezone,
      },
      end: {
        dateTime: appointment.endTime.toISOString(),
        timeZone: appointment.timezone,
      },
      attendees: [
        { email: appointment.client.email },
      ],
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 24 * 60 },
          { method: 'popup', minutes: 60 },
        ],
      },
      extendedProperties: {
        private: {
          schedlyAppointmentId: appointment.id,
        },
      },
    };

    const response = await calendar.events.insert({
      calendarId: connection.calendarId || 'primary',
      body: event,
      sendUpdates: 'all',
    });

    // Store the external event reference
    await this.db('appointment_external_events').insert({
      appointment_id: appointment.id,
      calendar_connection_id: connection.id,
      external_event_id: response.data.id,
    });

    return response.data;
  }
}
```

### 4. Real-time Updates with WebSockets

```typescript
// apps/api/src/modules/websocket/availability.gateway.ts
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL,
    credentials: true,
  },
  namespace: 'availability',
})
export class AvailabilityGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private userSockets = new Map<string, Set<string>>();

  async handleConnection(socket: Socket) {
    try {
      const user = await this.authenticateSocket(socket);

      // Track user's socket
      if (!this.userSockets.has(user.id)) {
        this.userSockets.set(user.id, new Set());
      }
      this.userSockets.get(user.id).add(socket.id);

      socket.data.userId = user.id;
      socket.emit('connected', { status: 'ok' });
    } catch (error) {
      socket.emit('error', { message: 'Authentication failed' });
      socket.disconnect();
    }
  }

  async handleDisconnect(socket: Socket) {
    const userId = socket.data.userId;
    if (userId && this.userSockets.has(userId)) {
      this.userSockets.get(userId).delete(socket.id);
      if (this.userSockets.get(userId).size === 0) {
        this.userSockets.delete(userId);
      }
    }
  }

  @SubscribeMessage('subscribe-availability')
  async handleSubscribeAvailability(
    socket: Socket,
    data: { providerId: string; date: string }
  ) {
    const room = `availability:${data.providerId}:${data.date}`;
    socket.join(room);

    // Send current availability immediately
    const availability = await this.availabilityService.getAvailability(
      data.providerId,
      new Date(data.date)
    );

    socket.emit('availability-update', {
      providerId: data.providerId,
      date: data.date,
      slots: availability,
    });
  }

  // Called when appointment is booked/cancelled
  async broadcastAvailabilityUpdate(
    providerId: string,
    date: Date
  ) {
    const dateStr = format(date, 'yyyy-MM-dd');
    const room = `availability:${providerId}:${dateStr}`;

    const availability = await this.availabilityService.getAvailability(
      providerId,
      date
    );

    this.server.to(room).emit('availability-update', {
      providerId,
      date: dateStr,
      slots: availability,
    });
  }
}
```

### 5. Payment Processing

```typescript
// apps/api/src/modules/payment/stripe.service.ts
import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
  private stripe: Stripe;

  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: '2023-10-16',
    });
  }

  async createPaymentIntent(
    appointment: Appointment,
    amount: number,
    currency: string = 'usd'
  ): Promise<Stripe.PaymentIntent> {
    const paymentIntent = await this.stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // Convert to cents
      currency,
      metadata: {
        appointmentId: appointment.id,
        providerId: appointment.providerId,
        clientId: appointment.clientId,
      },
      automatic_payment_methods: {
        enabled: true,
      },
      // Idempotency key prevents duplicate charges
      idempotencyKey: `appointment-${appointment.id}`,
    });

    // Store payment intent in database
    await this.paymentRepo.create({
      appointmentId: appointment.id,
      amount,
      currency,
      status: 'pending',
      paymentMethod: 'card',
      processor: 'stripe',
      processorPaymentId: paymentIntent.id,
      metadata: {
        clientSecret: paymentIntent.client_secret,
      },
    });

    return paymentIntent;
  }

  async handleWebhook(signature: string, payload: Buffer) {
    let event: Stripe.Event;

    try {
      event = this.stripe.webhooks.constructEvent(
        payload,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      throw new BadRequestException('Invalid webhook signature');
    }

    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.handlePaymentSuccess(event.data.object as Stripe.PaymentIntent);
        break;

      case 'payment_intent.payment_failed':
        await this.handlePaymentFailure(event.data.object as Stripe.PaymentIntent);
        break;

      case 'charge.refunded':
        await this.handleRefund(event.data.object as Stripe.Charge);
        break;

      default:
        this.logger.warn(`Unhandled webhook event: ${event.type}`);
    }
  }

  private async handlePaymentSuccess(paymentIntent: Stripe.PaymentIntent) {
    const appointmentId = paymentIntent.metadata.appointmentId;

    await this.db.transaction(async (trx) => {
      // Update payment status
      await trx('payments')
        .where('processor_payment_id', paymentIntent.id)
        .update({
          status: 'completed',
          updated_at: new Date(),
        });

      // Update appointment status
      await trx('appointments')
        .where('id', appointmentId)
        .update({
          status: 'confirmed',
          payment_status: 'paid',
          updated_at: new Date(),
        });
    });

    // Send confirmation email
    this.eventEmitter.emit('payment.completed', {
      appointmentId,
      paymentIntentId: paymentIntent.id,
    });
  }
}
```

## Testing Strategy

### Unit Tests
```typescript
// booking.service.spec.ts
describe('BookingService', () => {
  let service: BookingService;
  let mockRepo: jest.Mocked<Repository<Appointment>>;
  let mockRedis: jest.Mocked<Redis>;

  beforeEach(() => {
    // Setup mocks
  });

  describe('createBooking', () => {
    it('should create booking when slot is available', async () => {
      // Arrange
      const dto = createMockBookingDto();
      mockRepo.findOne.mockResolvedValue(null); // No conflicts
      mockRedis.set.mockResolvedValue('OK'); // Lock acquired

      // Act
      const result = await service.createBooking(dto);

      // Assert
      expect(result).toBeDefined();
      expect(mockRepo.save).toHaveBeenCalled();
      expect(mockRedis.del).toHaveBeenCalled(); // Lock released
    });

    it('should throw conflict when slot is taken', async () => {
      // Test double booking prevention
    });

    it('should rollback on payment failure', async () => {
      // Test transaction rollback
    });
  });
});
```

### Integration Tests
```typescript
// e2e/booking-flow.e2e-spec.ts
describe('Booking Flow E2E', () => {
  it('should complete full booking flow', async () => {
    // 1. Check availability
    const availabilityResponse = await request(app.getHttpServer())
      .get('/api/v1/availability')
      .query({
        providerId: 'test-provider',
        date: '2024-01-15',
        serviceId: 'test-service'
      })
      .expect(200);

    const slot = availabilityResponse.body.slots[0];

    // 2. Create booking
    const bookingResponse = await request(app.getHttpServer())
      .post('/api/v1/bookings')
      .send({
        providerId: 'test-provider',
        serviceId: 'test-service',
        startTime: slot.start,
        clientEmail: 'client@test.com',
        clientName: 'Test Client'
      })
      .expect(201);

    // 3. Verify slot is no longer available
    const updatedAvailability = await request(app.getHttpServer())
      .get('/api/v1/availability')
      .query({
        providerId: 'test-provider',
        date: '2024-01-15',
        serviceId: 'test-service'
      })
      .expect(200);

    expect(updatedAvailability.body.slots).not.toContainEqual(slot);
  });
});
```

## Deployment Configuration

### Kubernetes Manifests

```yaml
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: schedly-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: schedly-api
  template:
    metadata:
      labels:
        app: schedly-api
    spec:
      containers:
      - name: api
        image: schedly/api:latest
        ports:
        - containerPort: 3001
        env:
        - name: NODE_ENV
          value: "production"
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: schedly-secrets
              key: database-url
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 3001
          initialDelaySeconds: 5
          periodSeconds: 5
```

## Performance Monitoring

```typescript
// apps/api/src/common/monitoring/performance.interceptor.ts
import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import * as Sentry from '@sentry/node';

@Injectable()
export class PerformanceInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const transaction = Sentry.startTransaction({
      op: 'http.server',
      name: `${request.method} ${request.route.path}`,
    });

    Sentry.getCurrentHub().configureScope(scope => scope.setSpan(transaction));

    const now = Date.now();

    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - now;

        // Log slow requests
        if (duration > 1000) {
          this.logger.warn(`Slow request: ${request.method} ${request.url} took ${duration}ms`);
        }

        // Send metrics
        this.metricsService.recordHttpRequest({
          method: request.method,
          path: request.route.path,
          statusCode: context.switchToHttp().getResponse().statusCode,
          duration,
        });

        transaction.finish();
      }),
    );
  }
}
```

This implementation guide provides the detailed structure and critical code implementations needed to build Schedly successfully.