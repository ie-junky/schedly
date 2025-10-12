# Schedly - Meeting Booking System

A modern meeting booking system built with TypeScript, Next.js, NestJS, and PostgreSQL.

## Project Structure

```
schedly/
├── apps/
│   ├── web/          # Next.js frontend application
│   └── api/          # NestJS backend application
├── packages/
│   └── shared/       # Shared types and utilities
├── docs/            # Documentation
└── docker/          # Docker configurations
```

## Prerequisites

- Node.js 18+
- pnpm 8+
- PostgreSQL 15+
- Docker & Docker Compose (optional, for local development)

## Quick Start

### 1. Clone and Install Dependencies

```bash
# Clone the repository
git clone https://github.com/your-org/schedly.git
cd schedly

# Install dependencies
pnpm install
```

### 2. Environment Setup

```bash
# Copy environment variables
cp .env.example .env

# Update the .env file with your configuration:
# - Database credentials
# - Supabase Auth keys
# - Stripe API keys
# - SendGrid API key (or use Mailhog for development)
```

### 3. Database Setup

#### Option A: Using Docker (Recommended for development)

```bash
# Start PostgreSQL and Redis with Docker
docker-compose up -d

# Run database migrations
pnpm db:migrate
```

#### Option B: Using existing PostgreSQL

Update the `DATABASE_URL` in your `.env` file, then:

```bash
# Run database migrations
pnpm db:migrate

# (Optional) Seed the database with sample data
pnpm db:seed
```

### 4. Start Development Servers

```bash
# Start all applications in development mode
pnpm dev

# Or start individually:
pnpm --filter api dev    # Backend on http://localhost:3001
pnpm --filter web dev    # Frontend on http://localhost:3000
```

### 5. Access the Applications

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:3001/api/v1
- **API Documentation**: http://localhost:3001/api/docs (Swagger)
- **Database Studio**: Run `pnpm db:studio` (Prisma Studio)
- **Email UI** (Mailhog): http://localhost:8025 (if using Docker)

## Development Workflow

### Common Commands

```bash
# Development
pnpm dev                 # Start all apps in dev mode
pnpm build              # Build all apps
pnpm test               # Run tests
pnpm lint               # Run linting
pnpm type-check         # Type checking

# Database
pnpm db:migrate         # Run migrations
pnpm db:push           # Push schema changes (dev)
pnpm db:studio         # Open Prisma Studio
pnpm db:seed           # Seed database

# Individual apps
pnpm --filter api dev   # Start backend only
pnpm --filter web dev   # Start frontend only
```

### Project Structure Details

#### Backend (NestJS)

```
apps/api/
├── src/
│   ├── modules/        # Feature modules
│   │   ├── auth/      # Authentication
│   │   ├── bookings/  # Booking management
│   │   ├── availability/ # Availability engine
│   │   └── payments/  # Payment processing
│   ├── common/        # Shared utilities
│   └── main.ts        # Application entry
└── prisma/
    └── schema.prisma  # Database schema
```

#### Frontend (Next.js)

```
apps/web/
├── app/               # App Router pages
│   ├── (auth)/       # Auth pages (login, register)
│   ├── (dashboard)/  # Dashboard pages
│   └── book/         # Public booking flow
├── components/       # React components
├── lib/             # Utilities and API client
└── hooks/           # Custom React hooks
```

## Testing the MVP Features

### 1. User Registration & Login

1. Navigate to http://localhost:3000/register
2. Create a new account with email and password
3. Log in at http://localhost:3000/login

### 2. Provider Setup

1. After login, go to Dashboard
2. Set up your provider profile
3. Configure your services
4. Set your availability (weekly schedule)

### 3. Booking Flow

1. Visit the public booking page: http://localhost:3000/book/[provider-id]
2. Select a service
3. Choose an available time slot
4. Fill in booking details
5. Complete payment (if required)

### 4. Managing Appointments

1. View appointments in the dashboard
2. Cancel appointments (respecting cancellation policy)
3. View payment status

## Configuration

### Supabase Auth Setup

1. Create a project at https://supabase.com
2. Get your project URL and anon key
3. Update `.env` with Supabase credentials
4. Configure auth providers in Supabase dashboard

### Stripe Setup

1. Create a Stripe account at https://stripe.com
2. Get your API keys from the dashboard
3. Update `.env` with Stripe keys
4. Set up webhook endpoint for payment confirmations

### Email Configuration

For development, use Mailhog (included in docker-compose):
- SMTP: localhost:1025
- Web UI: http://localhost:8025

For production, configure SendGrid:
1. Create account at https://sendgrid.com
2. Get API key
3. Update `.env` with SendGrid credentials

## Deployment

### Building for Production

```bash
# Build all applications
pnpm build

# Run production build
pnpm start
```

### Database Migrations

```bash
# Generate migration from schema changes
pnpm --filter api prisma migrate dev --name your_migration_name

# Apply migrations in production
pnpm --filter api prisma migrate deploy
```

## Architecture Overview

- **Frontend**: Next.js 14 with App Router, React Query, Tailwind CSS
- **Backend**: NestJS with Prisma ORM, modular architecture
- **Database**: PostgreSQL with transaction safety for bookings
- **Auth**: Supabase Auth with JWT
- **Payments**: Stripe integration
- **Email**: SendGrid (production) / Mailhog (development)

## Key Features (MVP - Phase 1)

✅ User registration and authentication
✅ Single provider setup
✅ Basic service types with fixed duration
✅ Simple weekly recurring availability
✅ Book and cancel appointments
✅ Email confirmations
✅ Basic admin dashboard
✅ Stripe payment integration

## Troubleshooting

### Database Connection Issues

```bash
# Check if PostgreSQL is running
docker ps

# View PostgreSQL logs
docker-compose logs postgres

# Reset database (warning: deletes all data)
docker-compose down -v
docker-compose up -d
pnpm db:push
```

### Port Conflicts

If ports 3000, 3001, or 5432 are in use:

1. Stop conflicting services, or
2. Update ports in `.env` and `docker-compose.yml`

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

## Contributing

1. Create a feature branch
2. Make your changes
3. Run tests and linting
4. Submit a pull request

## License

MIT

## Support

For issues and questions, please open a GitHub issue or contact the development team.