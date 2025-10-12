# Schedly Cloudflare Workers Backend

Production-ready Cloudflare Workers implementation for Schedly's scheduling platform.

## Architecture Overview

- **API Worker**: Main REST API using Hono framework
- **Booking Coordinator**: Durable Object for preventing double-bookings
- **Notification Worker**: Queue consumer for email/SMS notifications
- **D1 Database**: SQLite-compatible distributed database
- **KV Storage**: Session management and caching
- **R2 Storage**: File uploads (avatars, documents)
- **Queues**: Async task processing

## Prerequisites

- Node.js 18+
- Cloudflare account
- Wrangler CLI installed globally: `npm install -g wrangler`

## Initial Setup

### 1. Clone and Install Dependencies

```bash
cd workers
npm install # Install root dependencies if any

# Install dependencies for each worker
cd api && npm install && cd ..
cd booking-coordinator && npm install && cd ..
cd notification-worker && npm install && cd ..
```

### 2. Cloudflare Login

```bash
wrangler login
```

### 3. Create Cloudflare Resources

```bash
# Create D1 Database
wrangler d1 create schedly-db

# Create KV Namespaces
wrangler kv:namespace create CACHE
wrangler kv:namespace create SESSIONS
wrangler kv:namespace create RATE_LIMIT

# Create R2 Buckets
wrangler r2 bucket create schedly-avatars
wrangler r2 bucket create schedly-documents

# Create Queues
wrangler queues create notification-queue
wrangler queues create sync-queue
wrangler queues create notification-dlq # Dead letter queue
```

### 4. Update Configuration

Update the IDs in each `wrangler.toml` file with the IDs from the resources you created:

- `account_id`: Your Cloudflare account ID
- `database_id`: From D1 create output
- KV namespace `id` values: From KV create outputs
- `zone_id`: Your domain's zone ID (if using custom domain)

### 5. Setup Environment Variables

```bash
# Copy environment variables template
cp .dev.vars.example .dev.vars

# Edit .dev.vars with your values
nano .dev.vars

# Set production secrets
wrangler secret put JWT_SECRET
wrangler secret put STRIPE_SECRET_KEY
wrangler secret put STRIPE_WEBHOOK_SECRET
wrangler secret put SENDGRID_API_KEY
wrangler secret put TWILIO_ACCOUNT_SID
wrangler secret put TWILIO_AUTH_TOKEN
```

### 6. Initialize Database

```bash
cd api

# Apply database schema
wrangler d1 execute schedly-db --file=./schema.sql

# Optional: Seed with sample data
wrangler d1 execute schedly-db --file=./seed.sql
```

## Development

### Start Development Servers

```bash
# Terminal 1: Booking Coordinator DO
cd workers/booking-coordinator
npm run dev

# Terminal 2: API Worker
cd workers/api
npm run dev

# Terminal 3: Notification Worker
cd workers/notification-worker
npm run dev
```

The API will be available at `http://localhost:8787`

### Testing

```bash
# Run tests for each worker
cd workers/api && npm test
cd workers/booking-coordinator && npm test
cd workers/notification-worker && npm test
```

## Deployment

### Deploy to Staging

```bash
# Deploy all workers to staging
cd workers/booking-coordinator && npm run deploy:staging
cd workers/api && npm run deploy:staging
cd workers/notification-worker && npm run deploy:staging
```

### Deploy to Production

```bash
# Deploy all workers to production
cd workers/booking-coordinator && npm run deploy:production
cd workers/api && npm run deploy:production
cd workers/notification-worker && npm run deploy:production
```

### Deployment Order

⚠️ **Important**: Deploy in this order to ensure dependencies are met:

1. Booking Coordinator (Durable Object)
2. API Worker
3. Notification Worker

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/forgot-password` - Request password reset
- `POST /api/auth/reset-password` - Reset password

### Bookings
- `GET /api/bookings` - List user's bookings
- `POST /api/bookings` - Create new booking
- `GET /api/bookings/:id` - Get booking details
- `DELETE /api/bookings/:id` - Cancel booking
- `PUT /api/bookings/:id/reschedule` - Reschedule booking

### Availability
- `GET /api/availability/:providerId` - Get provider availability
- `GET /api/availability/:providerId/next` - Get next available slot
- `PUT /api/availability/:providerId/rules` - Update availability rules
- `POST /api/availability/:providerId/exceptions` - Add exception (holiday, etc.)

### Providers
- `GET /api/providers` - List all providers
- `GET /api/providers/:id` - Get provider details
- `PUT /api/providers/:id` - Update provider profile
- `GET /api/providers/:id/services` - Get provider's services

### Services
- `GET /api/services` - List all services
- `GET /api/services/:id` - Get service details
- `POST /api/services` - Create service (admin)
- `PUT /api/services/:id` - Update service (admin)

### Payments
- `POST /api/payments/intent` - Create payment intent
- `GET /api/payments/appointments/:id` - Get payment status
- `POST /api/payments/appointments/:id/refund` - Process refund

## Monitoring

### View Logs

```bash
# Tail logs for each worker
wrangler tail --env production # API worker
wrangler tail --env production --worker booking-coordinator
wrangler tail --env production --worker notification-worker
```

### D1 Database Queries

```bash
# Execute queries directly
wrangler d1 execute schedly-db --command="SELECT COUNT(*) FROM appointments"

# Interactive console
wrangler d1 console schedly-db
```

## Troubleshooting

### Common Issues

1. **Double-booking occurring**
   - Ensure Booking Coordinator DO is deployed and accessible
   - Check DO logs for lock acquisition failures
   - Verify database indices are created

2. **Notifications not sending**
   - Check queue consumer logs
   - Verify SendGrid/Twilio credentials
   - Check dead letter queue for failed messages

3. **Authentication failing**
   - Verify JWT_SECRET is set correctly
   - Check KV session storage is accessible
   - Ensure tokens aren't expired

4. **Database connection errors**
   - Verify D1 database ID in wrangler.toml
   - Check database migrations are applied
   - Ensure proper bindings in worker code

## Performance Optimization

- **Caching**: Availability queries cached for 5 minutes in KV
- **Rate Limiting**: Implemented per-user and per-IP
- **Database Indices**: Optimized for common queries
- **Edge Location**: Deployed globally for low latency

## Security Features

- JWT authentication with refresh tokens
- Rate limiting on all endpoints
- SQL injection prevention via prepared statements
- CORS configured for specific origins
- Webhook signature verification (Stripe)
- Password hashing with salt

## Backup and Recovery

```bash
# Export D1 database
wrangler d1 export schedly-db --output=backup.sql

# Import from backup
wrangler d1 execute schedly-db --file=backup.sql
```

## Cost Estimation (10K bookings/month)

- Workers: ~$5/month
- D1: ~$0 (under free tier)
- Durable Objects: ~$5/month
- KV: ~$0 (under free tier)
- R2: ~$0 (under free tier)
- **Total: ~$10/month**

## Support

For issues or questions:
- Check worker logs: `wrangler tail`
- Review Cloudflare dashboard metrics
- Check D1 query performance
- Monitor queue backlogs

## License

MIT