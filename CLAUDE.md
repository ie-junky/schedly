# CLAUDE.md - Schedly Project

## Project Overview

**Schedly** is a modern meeting booking system similar to Acuity Scheduling. It enables service providers to manage appointments, availability, and payments through a user-friendly interface.

### Tech Stack

- **Frontend**: Next.js 15 with App Router, React 18, TailwindCSS, Radix UI, TanStack Query, Zustand
- **Backend (NestJS)**: NestJS 10 with Prisma ORM, PostgreSQL, Supabase Auth, Stripe payments
- **Backend (Cloudflare Workers)**: Hono framework, D1 database, Durable Objects, KV, R2, Queues
- **Shared**: TypeScript 5.3, Zod for validation
- **Build System**: Turborepo, pnpm 8.12.0
- **Infrastructure**: Docker Compose (local), Cloudflare Workers (production)

### Repository Structure

```
schedly/
├── apps/
│   ├── api/           # NestJS backend (PostgreSQL/Prisma)
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── availability/   # Availability calculation engine
│   │   │   │   └── bookings/       # Booking transaction handling
│   │   │   ├── config/
│   │   │   ├── test/
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   └── prisma/
│   │       └── schema.prisma       # Database schema
│   └── web/           # Next.js frontend
│       ├── app/
│       │   ├── book/              # Public booking flow
│       │   ├── dashboard/         # Provider dashboard
│       │   ├── availability/      # Availability management
│       │   ├── calendar/          # Calendar view
│       │   ├── services/          # Service management
│       │   ├── settings/          # User settings
│       │   ├── login/             # Authentication
│       │   └── register/
│       ├── components/
│       │   ├── booking/           # Booking UI components
│       │   └── ui/                # Shared UI components
│       ├── lib/
│       │   ├── api.ts             # API client
│       │   └── utils.ts           # Utility functions
│       └── types/
├── packages/
│   └── shared/        # Shared types and utilities (Zod schemas)
├── workers/           # Cloudflare Workers (alternative backend)
│   ├── api/                       # Main API worker (Hono + D1)
│   ├── booking-coordinator/       # Durable Object for booking locks
│   └── notification-worker/       # Queue consumer for notifications
└── docker/            # Docker configurations
```

---

## Development Commands

### Monorepo Commands (from root)

```bash
# Install dependencies
pnpm install

# Start all apps in development mode
pnpm dev

# Build all apps
pnpm build

# Run tests across all apps
pnpm test

# Linting and type checking
pnpm lint
pnpm type-check

# Format code
pnpm format
```

### Database Commands

```bash
# Run Prisma migrations (development)
pnpm db:migrate

# Push schema changes without migration (dev only)
pnpm db:push

# Seed database with sample data
pnpm db:seed

# Open Prisma Studio (database GUI)
pnpm db:studio
```

### Individual App Commands

```bash
# Start backend only (NestJS on port 3001)
pnpm --filter api dev

# Start frontend only (Next.js on port 3000)
pnpm --filter web dev

# Run backend tests
pnpm --filter api test
pnpm --filter api test:watch
pnpm --filter api test:cov
pnpm --filter api test:e2e

# Type-check frontend
pnpm --filter web type-check
```

### Docker Commands (Local Development)

```bash
# Start PostgreSQL, Redis, and Mailhog
docker-compose up -d

# Stop services
docker-compose down

# Reset database (WARNING: deletes all data)
docker-compose down -v && docker-compose up -d

# View logs
docker-compose logs -f postgres
```

### Cloudflare Workers Commands

```bash
# API Worker
cd workers/api
wrangler dev --local --persist       # Local development
wrangler deploy                       # Deploy to production
wrangler tail                         # View live logs
wrangler d1 migrations apply schedly-db  # Run D1 migrations

# Booking Coordinator (Durable Object)
cd workers/booking-coordinator
wrangler dev --local --persist
wrangler deploy

# Notification Worker
cd workers/notification-worker
wrangler dev --local
wrangler deploy
```

---

## Local Development Setup

### 1. Prerequisites

- Node.js 18+
- pnpm 8+ (`npm install -g pnpm`)
- Docker & Docker Compose
- Wrangler CLI (`npm install -g wrangler`) for Cloudflare Workers

### 2. Environment Setup

```bash
# Copy environment template
cp .env.example .env

# Configure required variables:
# - DATABASE_URL (PostgreSQL connection)
# - SUPABASE_URL, SUPABASE_ANON_KEY (authentication)
# - STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY (payments)
```

### 3. Start Services

```bash
# Start database and email services
docker-compose up -d

# Install dependencies
pnpm install

# Run database migrations
pnpm db:migrate

# Start development servers
pnpm dev
```

### 4. Access Points

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:3001/api/v1
- **API Docs (Swagger)**: http://localhost:3001/api/docs
- **Database Studio**: `pnpm db:studio`
- **Email UI (Mailhog)**: http://localhost:8025

---

## Architecture Notes

### Database Schema (Prisma)

Core models in `apps/api/prisma/schema.prisma`:

- **User**: Authentication and profile data
- **Provider**: Service provider (staff member)
- **Service**: Appointment types with duration, price, booking rules
- **ProviderService**: Many-to-many provider-service associations
- **Appointment**: Booked appointments with status tracking
- **AvailabilityRule**: Weekly recurring availability patterns
- **Payment**: Stripe payment records

### Key Features (MVP)

- User registration and authentication (Supabase Auth)
- Single/multi-provider setup
- Service types with fixed duration and pricing
- Weekly recurring availability rules
- Book and cancel appointments
- Email confirmations (SendGrid/Mailhog)
- Stripe payment integration
- Basic admin dashboard

### Availability Engine

The availability calculator (`apps/api/src/modules/availability/`) handles:
- Weekly recurring rules (day of week + time ranges)
- Service duration and buffer times
- Conflict detection with existing appointments
- Timezone conversion

### Booking Transaction Safety

The booking module (`apps/api/src/modules/bookings/`) implements:
- Pessimistic locking to prevent double-bookings
- Database exclusion constraints
- Transaction rollback on conflicts

### Cloudflare Workers Architecture

Alternative serverless backend using:
- **D1**: SQLite-compatible database
- **Durable Objects**: BookingCoordinator for atomic booking locks
- **KV**: Sessions, caching, rate limiting
- **R2**: Avatar and document storage
- **Queues**: Async notification processing

---

## Testing

### Backend Tests (NestJS/Jest)

```bash
# Unit tests
pnpm --filter api test

# Watch mode
pnpm --filter api test:watch

# Coverage report
pnpm --filter api test:cov

# E2E tests
pnpm --filter api test:e2e
```

Test utilities located in `apps/api/src/test/`:
- `mocks/prisma.mock.ts` - Prisma client mocks
- `mocks/services.mock.ts` - Service mocks
- `setup/test-utils.ts` - Test helpers
- `factories/user.factory.ts` - Test data factories

### Cloudflare Workers Tests (Vitest)

```bash
cd workers/api
pnpm test
```

---

## Environment Variables

### Required for Development

```env
# Database
DATABASE_URL="postgresql://schedly:schedly_dev_password@localhost:5432/schedly"

# Supabase Auth
SUPABASE_URL="https://your-project.supabase.co"
SUPABASE_ANON_KEY="your-anon-key"
SUPABASE_JWT_SECRET="your-jwt-secret"

# Stripe
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# Frontend
NEXT_PUBLIC_API_URL="http://localhost:3001/api/v1"
NEXT_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-key"
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_test_..."
```

### Feature Flags

```env
ENABLE_PAYMENTS=true
ENABLE_SMS=false
ENABLE_CALENDAR_SYNC=false
ENABLE_WAITLIST=false
```

---

## Deployment

### Cloudflare Deployment

1. Deploy Durable Objects first: `cd workers/booking-coordinator && wrangler deploy`
2. Deploy API Worker: `cd workers/api && wrangler deploy`
3. Deploy Notification Worker: `cd workers/notification-worker && wrangler deploy`
4. Deploy Frontend to Pages: `cd apps/web && wrangler pages deploy`

See `CLOUDFLARE_DEPLOYMENT.md` for detailed instructions.

### Production Database Migrations

```bash
# NestJS/Prisma
pnpm --filter api prisma migrate deploy

# Cloudflare D1
wrangler d1 execute schedly-db --file=migrations/001_schema.sql
```

---

## Project Conventions

### Code Style

- TypeScript strict mode enabled
- ESLint + Prettier for formatting
- Use absolute imports in Next.js (`@/components/...`)
- Prisma model names are PascalCase, DB columns are snake_case

### API Endpoints

REST API follows pattern: `/api/v1/{resource}`

- `GET /api/v1/providers/:id/availability` - Get available slots
- `POST /api/v1/bookings` - Create booking
- `PATCH /api/v1/bookings/:id/cancel` - Cancel booking
- `GET /api/v1/services` - List services

### Component Organization

- UI primitives in `components/ui/` (Button, Card, Input, etc.)
- Feature components in `components/{feature}/` (booking/, etc.)
- Page components in `app/{route}/page.tsx`

---

## Troubleshooting

### Database Connection Issues

```bash
# Check if PostgreSQL is running
docker ps | grep postgres

# View PostgreSQL logs
docker-compose logs postgres

# Reset database
docker-compose down -v && docker-compose up -d && pnpm db:push
```

### Build Errors

```bash
# Clear build cache
pnpm clean

# Reinstall dependencies
rm -rf node_modules pnpm-lock.yaml
pnpm install

# Regenerate Prisma client
pnpm --filter api prisma generate
```

### Port Conflicts

Default ports: Frontend (3000), Backend (3001), PostgreSQL (5432), Redis (6379), Mailhog (8025/1025)

---

## Key Files Reference

| Purpose | File Path |
|---------|-----------|
| Root package.json | `/package.json` |
| Turborepo config | `/turbo.json` |
| pnpm workspace | `/pnpm-workspace.yaml` |
| Docker services | `/docker-compose.yml` |
| Environment template | `/.env.example` |
| Database schema | `/apps/api/prisma/schema.prisma` |
| API entry point | `/apps/api/src/main.ts` |
| Frontend entry | `/apps/web/app/page.tsx` |
| Shared types | `/packages/shared/src/index.ts` |
| Workers API | `/workers/api/src/index.ts` |
| Architecture docs | `/ARCHITECTURE.md` |
| Cloudflare deployment | `/CLOUDFLARE_DEPLOYMENT.md` |
