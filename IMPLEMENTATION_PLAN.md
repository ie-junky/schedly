# Schedly MVP Implementation Plan

## Context Understanding

Based on the architecture document, we're building a meeting booking system MVP (Phase 1) with:
- **Backend**: TypeScript/Node.js with NestJS
- **Frontend**: Next.js 14+ with React (App Router)
- **Database**: PostgreSQL with Prisma ORM (recommended for MVP)
- **Auth**: Supabase Auth
- **Payments**: Stripe
- **Timeline**: 6 weeks

## Recommended Approach

**Key Architectural Decision**: Start with a well-organized monorepo that allows frontend and backend to share types while maintaining clear boundaries. This approach provides development velocity while keeping the option to split services later.

## 1. Project Structure

```
schedly/
├── apps/
│   ├── web/                    # Next.js frontend application
│   │   ├── app/                # App Router pages
│   │   ├── components/         # React components
│   │   ├── lib/               # Client utilities
│   │   ├── hooks/             # Custom React hooks
│   │   └── styles/            # Global styles
│   │
│   └── api/                    # NestJS backend application
│       ├── src/
│       │   ├── modules/       # Feature modules
│       │   ├── common/        # Shared utilities
│       │   └── main.ts        # Application entry
│       └── prisma/
│           ├── schema.prisma  # Database schema
│           └── migrations/    # Database migrations
│
├── packages/
│   ├── shared/                # Shared types and utilities
│   │   ├── types/            # TypeScript interfaces
│   │   ├── constants/        # Shared constants
│   │   └── utils/            # Shared utilities
│   │
│   └── ui/                    # Shared UI components (optional)
│       ├── components/       # Reusable components
│       └── styles/          # Design tokens
│
├── docker/                     # Docker configurations
│   ├── Dockerfile.api
│   ├── Dockerfile.web
│   └── docker-compose.yml
│
├── .env.example               # Environment variables template
├── pnpm-workspace.yaml        # PNPM workspace configuration
├── turbo.json                # Turborepo configuration
└── package.json              # Root package.json
```

## 2. Backend Code Structure (NestJS)

### Module Organization

```typescript
// apps/api/src/modules/
├── auth/                      # Authentication module
│   ├── auth.module.ts
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   ├── guards/
│   │   ├── jwt-auth.guard.ts
│   │   └── roles.guard.ts
│   ├── decorators/
│   │   ├── current-user.decorator.ts
│   │   └── roles.decorator.ts
│   └── strategies/
│       └── jwt.strategy.ts
│
├── users/                     # User management
│   ├── users.module.ts
│   ├── users.controller.ts
│   ├── users.service.ts
│   └── dto/
│       ├── create-user.dto.ts
│       └── update-user.dto.ts
│
├── providers/                 # Provider management
│   ├── providers.module.ts
│   ├── providers.controller.ts
│   ├── providers.service.ts
│   └── dto/
│
├── services/                  # Service types
│   ├── services.module.ts
│   ├── services.controller.ts
│   ├── services.service.ts
│   └── dto/
│
├── availability/             # Availability engine
│   ├── availability.module.ts
│   ├── availability.controller.ts
│   ├── availability.service.ts
│   ├── availability.calculator.ts
│   └── dto/
│
├── bookings/                 # Booking management
│   ├── bookings.module.ts
│   ├── bookings.controller.ts
│   ├── bookings.service.ts
│   ├── booking.transaction.ts
│   └── dto/
│
├── payments/                 # Payment processing
│   ├── payments.module.ts
│   ├── payments.controller.ts
│   ├── payments.service.ts
│   ├── stripe.service.ts
│   └── dto/
│
└── notifications/            # Email notifications
    ├── notifications.module.ts
    ├── notifications.service.ts
    ├── email.service.ts
    └── templates/
```

### Key Service Implementations

```typescript
// apps/api/src/modules/availability/availability.service.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AvailabilityCalculator } from './availability.calculator';

@Injectable()
export class AvailabilityService {
  constructor(
    private prisma: PrismaService,
    private calculator: AvailabilityCalculator
  ) {}

  async getAvailableSlots(
    providerId: string,
    serviceId: string,
    startDate: Date,
    endDate: Date
  ) {
    // 1. Fetch availability rules
    const rules = await this.prisma.availabilityRule.findMany({
      where: { providerId, isActive: true },
      orderBy: { priority: 'desc' }
    });

    // 2. Fetch existing appointments
    const appointments = await this.prisma.appointment.findMany({
      where: {
        providerId,
        startTime: { gte: startDate, lte: endDate },
        status: { notIn: ['cancelled', 'no_show'] }
      }
    });

    // 3. Get service details
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId }
    });

    // 4. Calculate available slots
    return this.calculator.calculateSlots(
      rules,
      appointments,
      service,
      startDate,
      endDate
    );
  }
}
```

```typescript
// apps/api/src/modules/bookings/booking.transaction.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BookingTransaction {
  constructor(private prisma: PrismaService) {}

  async createBooking(dto: CreateBookingDto) {
    return await this.prisma.$transaction(async (tx) => {
      // 1. Lock the time slot
      const conflicts = await tx.appointment.findFirst({
        where: {
          providerId: dto.providerId,
          status: { notIn: ['cancelled', 'no_show'] },
          AND: [
            { startTime: { lt: dto.endTime } },
            { endTime: { gt: dto.startTime } }
          ]
        }
      });

      if (conflicts) {
        throw new ConflictException('Time slot not available');
      }

      // 2. Create appointment
      const appointment = await tx.appointment.create({
        data: {
          providerId: dto.providerId,
          clientId: dto.clientId,
          serviceId: dto.serviceId,
          startTime: dto.startTime,
          endTime: dto.endTime,
          status: 'scheduled',
          timezone: dto.timezone
        }
      });

      // 3. Create payment intent if required
      if (dto.requiresPayment) {
        await tx.payment.create({
          data: {
            appointmentId: appointment.id,
            amount: dto.amount,
            currency: 'USD',
            status: 'pending'
          }
        });
      }

      return appointment;
    }, {
      isolationLevel: 'Serializable'
    });
  }
}
```

## 3. Frontend Code Structure (Next.js)

### App Router Structure

```
apps/web/app/
├── (auth)/                    # Auth group layout
│   ├── login/
│   │   └── page.tsx
│   ├── register/
│   │   └── page.tsx
│   └── layout.tsx
│
├── (dashboard)/              # Dashboard group layout
│   ├── dashboard/
│   │   ├── page.tsx
│   │   ├── appointments/
│   │   ├── services/
│   │   └── availability/
│   └── layout.tsx
│
├── book/                     # Public booking flow
│   ├── [providerId]/
│   │   ├── page.tsx         # Service selection
│   │   └── [serviceId]/
│   │       ├── page.tsx     # Time slot selection
│   │       └── confirm/
│   │           └── page.tsx # Booking confirmation
│
├── api/                      # API routes (if needed)
│   └── webhooks/
│       └── stripe/
│           └── route.ts
│
├── layout.tsx               # Root layout
├── page.tsx                 # Home page
└── providers.tsx           # Context providers
```

### Component Organization

```
apps/web/components/
├── booking/
│   ├── ServiceSelector.tsx
│   ├── TimeSlotPicker.tsx
│   ├── BookingForm.tsx
│   └── BookingConfirmation.tsx
│
├── dashboard/
│   ├── AppointmentList.tsx
│   ├── AppointmentCard.tsx
│   ├── ServiceManager.tsx
│   └── AvailabilityEditor.tsx
│
├── ui/                      # Base UI components
│   ├── Button.tsx
│   ├── Card.tsx
│   ├── Input.tsx
│   ├── Select.tsx
│   └── DatePicker.tsx
│
└── layouts/
    ├── DashboardLayout.tsx
    └── PublicLayout.tsx
```

### State Management & API Integration

```typescript
// apps/web/lib/api/client.ts
import axios from 'axios';

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  withCredentials: true
});

// Add auth interceptor
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
```

```typescript
// apps/web/hooks/useAvailability.ts
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';

export function useAvailability(
  providerId: string,
  serviceId: string,
  date: Date
) {
  return useQuery({
    queryKey: ['availability', providerId, serviceId, date],
    queryFn: async () => {
      const { data } = await apiClient.get('/availability', {
        params: {
          providerId,
          serviceId,
          date: date.toISOString()
        }
      });
      return data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}
```

## 4. Database Schema for MVP

```prisma
// apps/api/prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id        String   @id @default(cuid())
  email     String   @unique
  firstName String?
  lastName  String?
  phone     String?
  timezone  String   @default("UTC")

  // Relations
  provider     Provider?
  appointments Appointment[] @relation("ClientAppointments")

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Provider {
  id          String  @id @default(cuid())
  userId      String  @unique
  displayName String
  bio         String?
  isActive    Boolean @default(true)

  // Relations
  user              User               @relation(fields: [userId], references: [id])
  services          ProviderService[]
  appointments      Appointment[]
  availabilityRules AvailabilityRule[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Service {
  id               String  @id @default(cuid())
  name             String
  description      String?
  durationMinutes  Int
  price            Decimal @db.Decimal(10, 2)
  currency         String  @default("USD")
  requiresPayment  Boolean @default(false)

  // Booking rules
  maxAdvanceDays   Int @default(30)
  minAdvanceHours  Int @default(24)

  // Relations
  providers    ProviderService[]
  appointments Appointment[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model ProviderService {
  providerId String
  serviceId  String
  isActive   Boolean @default(true)

  provider Provider @relation(fields: [providerId], references: [id])
  service  Service  @relation(fields: [serviceId], references: [id])

  @@id([providerId, serviceId])
}

model Appointment {
  id         String   @id @default(cuid())
  providerId String
  clientId   String
  serviceId  String

  status    AppointmentStatus @default(SCHEDULED)
  startTime DateTime
  endTime   DateTime
  timezone  String

  notes           String?
  cancellationReason String?
  cancelledAt     DateTime?

  // Relations
  provider Provider @relation(fields: [providerId], references: [id])
  client   User     @relation("ClientAppointments", fields: [clientId], references: [id])
  service  Service  @relation(fields: [serviceId], references: [id])
  payment  Payment?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([providerId, startTime])
  @@index([clientId])
  @@index([status])
}

model AvailabilityRule {
  id         String   @id @default(cuid())
  providerId String

  dayOfWeek  Int      // 0-6 (Sunday-Saturday)
  startTime  String   // "09:00"
  endTime    String   // "17:00"
  isActive   Boolean  @default(true)

  provider Provider @relation(fields: [providerId], references: [id])

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([providerId])
}

model Payment {
  id            String   @id @default(cuid())
  appointmentId String   @unique

  amount    Decimal @db.Decimal(10, 2)
  currency  String  @default("USD")
  status    PaymentStatus

  stripePaymentIntentId String?

  appointment Appointment @relation(fields: [appointmentId], references: [id])

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

enum AppointmentStatus {
  SCHEDULED
  CONFIRMED
  CANCELLED
  COMPLETED
  NO_SHOW
}

enum PaymentStatus {
  PENDING
  PROCESSING
  COMPLETED
  FAILED
  REFUNDED
}
```

## 5. Key Implementation Files

### Backend Critical Files

```typescript
// apps/api/src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    transform: true,
  }));

  app.setGlobalPrefix('api/v1');

  await app.listen(3001);
}
bootstrap();
```

```typescript
// apps/api/src/modules/auth/auth.service.ts
import { Injectable } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthService {
  private supabase;

  constructor(private prisma: PrismaService) {
    this.supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_KEY!
    );
  }

  async register(email: string, password: string) {
    // Create Supabase auth user
    const { data: authUser, error } = await this.supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true
    });

    if (error) throw error;

    // Create user in our database
    const user = await this.prisma.user.create({
      data: {
        id: authUser.user.id,
        email
      }
    });

    return user;
  }

  async validateToken(token: string) {
    const { data: { user }, error } = await this.supabase.auth.getUser(token);

    if (error || !user) {
      throw new UnauthorizedException('Invalid token');
    }

    return this.prisma.user.findUnique({
      where: { id: user.id }
    });
  }
}
```

### Frontend Critical Files

```tsx
// apps/web/app/book/[providerId]/[serviceId]/page.tsx
'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAvailability } from '@/hooks/useAvailability';
import { TimeSlotPicker } from '@/components/booking/TimeSlotPicker';
import { BookingForm } from '@/components/booking/BookingForm';

export default function BookingPage() {
  const params = useParams();
  const router = useRouter();
  const [selectedSlot, setSelectedSlot] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());

  const { data: slots, isLoading } = useAvailability(
    params.providerId as string,
    params.serviceId as string,
    selectedDate
  );

  const handleBooking = async (formData: any) => {
    try {
      const response = await apiClient.post('/bookings', {
        providerId: params.providerId,
        serviceId: params.serviceId,
        startTime: selectedSlot,
        ...formData
      });

      if (response.data.payment) {
        // Redirect to Stripe checkout
        router.push(response.data.payment.checkoutUrl);
      } else {
        // Redirect to confirmation
        router.push(`/book/confirmation/${response.data.id}`);
      }
    } catch (error) {
      console.error('Booking failed:', error);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1>Book Appointment</h1>

      <TimeSlotPicker
        slots={slots}
        selectedSlot={selectedSlot}
        onSelectSlot={setSelectedSlot}
        onDateChange={setSelectedDate}
        isLoading={isLoading}
      />

      {selectedSlot && (
        <BookingForm
          onSubmit={handleBooking}
          selectedTime={selectedSlot}
        />
      )}
    </div>
  );
}
```

## 6. Development Setup

### Dependencies to Install

```json
// Root package.json
{
  "name": "schedly",
  "private": true,
  "scripts": {
    "dev": "turbo dev",
    "build": "turbo build",
    "start": "turbo start",
    "lint": "turbo lint",
    "test": "turbo test",
    "db:migrate": "pnpm --filter api db:migrate",
    "db:push": "pnpm --filter api db:push",
    "db:studio": "pnpm --filter api db:studio"
  },
  "devDependencies": {
    "turbo": "^1.11.0",
    "@types/node": "^20.0.0",
    "typescript": "^5.3.0"
  }
}
```

```json
// apps/api/package.json
{
  "dependencies": {
    "@nestjs/common": "^10.0.0",
    "@nestjs/core": "^10.0.0",
    "@nestjs/platform-express": "^10.0.0",
    "@prisma/client": "^5.0.0",
    "@supabase/supabase-js": "^2.38.0",
    "stripe": "^14.0.0",
    "@nestjs/jwt": "^10.0.0",
    "@nestjs/passport": "^10.0.0",
    "passport-jwt": "^4.0.0",
    "class-validator": "^0.14.0",
    "class-transformer": "^0.5.0",
    "@sendgrid/mail": "^8.0.0"
  },
  "devDependencies": {
    "prisma": "^5.0.0"
  }
}
```

```json
// apps/web/package.json
{
  "dependencies": {
    "next": "14.0.0",
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "@tanstack/react-query": "^5.0.0",
    "zustand": "^4.4.0",
    "@radix-ui/react-dialog": "^1.0.0",
    "@radix-ui/react-select": "^2.0.0",
    "tailwindcss": "^3.3.0",
    "axios": "^1.6.0",
    "date-fns": "^2.30.0",
    "react-hook-form": "^7.47.0",
    "zod": "^3.22.0",
    "@hookform/resolvers": "^3.3.0"
  }
}
```

### Environment Variables

```bash
# .env.example

# Database
DATABASE_URL="postgresql://user:password@localhost:5432/schedly"

# Supabase Auth
SUPABASE_URL="https://your-project.supabase.co"
SUPABASE_ANON_KEY="your-anon-key"
SUPABASE_SERVICE_KEY="your-service-key"

# Stripe
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# SendGrid
SENDGRID_API_KEY="SG...."
SENDGRID_FROM_EMAIL="noreply@schedly.com"

# Frontend
NEXT_PUBLIC_API_URL="http://localhost:3001/api/v1"
NEXT_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-key"
```

### Docker Setup

```yaml
# docker-compose.yml
version: '3.8'

services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_USER: schedly
      POSTGRES_PASSWORD: password
      POSTGRES_DB: schedly
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

volumes:
  postgres_data:
```

## 7. Implementation Order

### Week 1: Foundation
1. **Day 1-2**: Project setup
   - Initialize monorepo with pnpm workspaces
   - Setup Turborepo
   - Configure TypeScript, ESLint, Prettier
   - Setup PostgreSQL with Docker
   - Initialize Prisma schema

2. **Day 3-4**: Authentication
   - Integrate Supabase Auth
   - Create auth module in NestJS
   - Setup JWT validation
   - Create login/register pages
   - Implement protected routes

3. **Day 5**: Basic data models
   - Complete Prisma schema
   - Run initial migrations
   - Create CRUD services for User, Provider, Service

### Week 2: Core Booking Flow
1. **Day 1-2**: Availability engine
   - Implement availability rules
   - Create availability calculator
   - Build time slot generation

2. **Day 3-4**: Booking transaction
   - Implement booking creation with conflict checking
   - Add database constraints
   - Create booking API endpoints

3. **Day 5**: Frontend booking flow
   - Service selection page
   - Time slot picker component
   - Booking form

### Week 3: Payment Integration
1. **Day 1-2**: Stripe setup
   - Integrate Stripe SDK
   - Create payment intents
   - Handle webhooks

2. **Day 3-4**: Payment flow
   - Add payment to booking process
   - Create success/failure pages
   - Implement refunds

3. **Day 5**: Testing payment scenarios

### Week 4: Dashboard & Management
1. **Day 1-2**: Provider dashboard
   - Appointment list view
   - Appointment details
   - Cancel functionality

2. **Day 3-4**: Service management
   - CRUD for services
   - Provider-service associations

3. **Day 5**: Availability management
   - Weekly schedule editor
   - Save availability rules

### Week 5: Notifications & Polish
1. **Day 1-2**: Email notifications
   - SendGrid integration
   - Email templates
   - Confirmation emails

2. **Day 3-4**: UI polish
   - Loading states
   - Error handling
   - Responsive design

3. **Day 5**: End-to-end testing

### Week 6: Deployment & Documentation
1. **Day 1-2**: Production setup
   - Environment configuration
   - Database migrations
   - CI/CD pipeline

2. **Day 3-4**: Deployment
   - Deploy to cloud provider
   - SSL setup
   - Monitoring

3. **Day 5**: Documentation and handoff

## 8. Critical Code Patterns

### Booking Transaction Pattern

```typescript
// Ensure ACID compliance for bookings
class BookingService {
  async createBooking(dto: CreateBookingDto) {
    // Use serializable isolation level to prevent conflicts
    return this.prisma.$transaction(
      async (tx) => {
        // Your booking logic here
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 10000,
      }
    );
  }
}
```

### Availability Checking Pattern

```typescript
class AvailabilityCalculator {
  calculateSlots(
    rules: AvailabilityRule[],
    appointments: Appointment[],
    service: Service,
    startDate: Date,
    endDate: Date
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];
    const slotDuration = service.durationMinutes;

    // For each day in range
    for (let date = startDate; date <= endDate; date = addDays(date, 1)) {
      const dayOfWeek = date.getDay();

      // Find applicable rules for this day
      const dayRules = rules.filter(r => r.dayOfWeek === dayOfWeek);

      for (const rule of dayRules) {
        // Generate slots based on rule
        const daySlots = this.generateDaySlots(
          date,
          rule.startTime,
          rule.endTime,
          slotDuration
        );

        // Filter out conflicts
        const availableSlots = daySlots.filter(slot =>
          !this.hasConflict(slot, appointments)
        );

        slots.push(...availableSlots);
      }
    }

    return slots;
  }
}
```

### Stripe Integration Pattern

```typescript
class StripeService {
  private stripe: Stripe;

  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2023-10-16',
    });
  }

  async createPaymentIntent(
    amount: number,
    appointmentId: string
  ): Promise<PaymentIntent> {
    return this.stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // Convert to cents
      currency: 'usd',
      metadata: {
        appointmentId,
      },
      automatic_payment_methods: {
        enabled: true,
      },
    });
  }

  async handleWebhook(payload: Buffer, signature: string) {
    const event = this.stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );

    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.handlePaymentSuccess(event.data.object);
        break;
      case 'payment_intent.payment_failed':
        await this.handlePaymentFailure(event.data.object);
        break;
    }
  }
}
```

### Supabase Auth Pattern

```typescript
// Middleware for Next.js
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';

export async function middleware(req: NextRequest) {
  const res = NextResponse.next();
  const supabase = createMiddlewareClient({ req, res });

  const { data: { session } } = await supabase.auth.getSession();

  if (!session && req.nextUrl.pathname.startsWith('/dashboard')) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  return res;
}
```

## Next Steps

1. **Initialize the project**: Run the setup commands to create the monorepo structure
2. **Setup database**: Create PostgreSQL database and run initial migrations
3. **Configure Supabase**: Create project and get credentials
4. **Setup Stripe**: Create account and get API keys
5. **Start development**: Follow the week-by-week implementation order

## Development Commands

```bash
# Initial setup
npx create-turbo@latest schedly
cd schedly
pnpm install

# Database setup
pnpm --filter api prisma init
pnpm --filter api prisma migrate dev --name init
pnpm --filter api prisma studio

# Development
pnpm dev           # Start all apps
pnpm build         # Build all apps
pnpm test          # Run tests

# Individual app commands
pnpm --filter web dev
pnpm --filter api dev
```

This implementation plan provides a concrete, actionable roadmap for building the Schedly MVP in 6 weeks. The structure is designed for maintainability, scalability, and rapid development while keeping the option open for future microservices migration.