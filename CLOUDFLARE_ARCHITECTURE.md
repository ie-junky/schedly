# Schedly on Cloudflare: Complete Architecture

## Overview

Schedly redesigned to run entirely on Cloudflare's edge infrastructure for global performance and scalability.

## Architecture Stack

```
┌─────────────────────────────────────────────────────────────────┐
│                        Cloudflare Pages                          │
│                    Next.js Frontend (SSR/SSG)                   │
│                   Deployed with @cloudflare/next-on-pages       │
└─────────────────────────────────────────────────────────────────┘
                                    │
                                    ↓ API Calls
┌─────────────────────────────────────────────────────────────────┐
│                      Cloudflare Workers                          │
│                         API Gateway                              │
│                    (Hono Framework + Zod)                        │
├─────────────────────────────────────────────────────────────────┤
│  /api/bookings  │  /api/availability  │  /api/payments  │ /api/* │
└─────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴──────────────┐
                    ↓                              ↓
┌─────────────────────────────────┐  ┌─────────────────────────────┐
│     Durable Objects (DO)         │  │    Workers KV Cache         │
│  Booking Coordination Service    │  │   - Availability cache      │
│   - Mutex locks per provider     │  │   - Session storage         │
│   - Real-time slot reservation   │  │   - Rate limiting           │
└─────────────────────────────────┘  └─────────────────────────────┘
                    │
                    ↓
┌─────────────────────────────────────────────────────────────────┐
│                         Cloudflare D1                            │
│                     (SQLite Database)                            │
├───────────────┬──────────────┬──────────────┬──────────────────┤
│ appointments  │   providers  │   services   │    payments      │
│   (bookings)  │   (staff)    │   (types)    │  (transactions)  │
└───────────────┴──────────────┴──────────────┴──────────────────┘
                                    │
                    ┌───────────────┴──────────────┐
                    ↓                              ↓
┌─────────────────────────────────┐  ┌─────────────────────────────┐
│      Cloudflare Queues           │  │      Cloudflare R2          │
│  - Email notifications           │  │   - Avatar storage          │
│  - SMS dispatch                  │  │   - Document uploads        │
│  - Calendar sync jobs            │  │   - Invoice PDFs            │
└─────────────────────────────────┘  └─────────────────────────────┘
```

## Core Components

### 1. Cloudflare Workers API (Hono)
- Lightweight, fast routing with Hono framework
- Zod validation for type safety
- JWT-based authentication
- Sub-10ms response times at the edge

### 2. Durable Objects for Booking Coordination
- **Critical for preventing double-bookings**
- Provides strong consistency guarantees
- Implements distributed locking per provider
- Handles concurrent booking attempts safely

### 3. D1 Database (SQLite)
- Distributed SQLite with global replication
- Optimized schema for edge queries
- Text-based date storage (ISO 8601)
- Optimistic locking with version numbers

### 4. Workers KV for Caching
- Availability slot caching (5-minute TTL)
- Session storage
- Rate limiting counters
- Eventually consistent, fast reads

### 5. Cloudflare Queues
- Asynchronous notification dispatch
- Email and SMS processing
- Calendar sync jobs
- Retry with exponential backoff

### 6. R2 Object Storage
- User avatars and profile images
- PDF invoices
- Document uploads
- S3-compatible API

## Double-Booking Prevention Strategy

### The Challenge
SQLite (D1) doesn't have PostgreSQL's Serializable isolation or exclusion constraints. We need a different approach to prevent concurrent bookings of the same time slot.

### The Solution: Durable Objects

Durable Objects provide:
1. **Strong Consistency** - Single-threaded execution per object
2. **Distributed Locks** - Coordinated access across regions
3. **State Management** - Durable storage with transactional guarantees

### Implementation Flow

```
1. User requests booking
   ↓
2. API Worker forwards to Durable Object (keyed by providerId)
   ↓
3. Durable Object acquires lock on time slot
   ↓
4. Check D1 for conflicts
   ↓
5. If available, create appointment in D1
   ↓
6. Release lock and return success
```

### Lock Management

- Each provider has a dedicated Durable Object instance
- Locks are time-slot specific (e.g., "2024-01-15T10:00:00Z")
- 30-second TTL with automatic cleanup
- Alarm-based expiration for reliability

## Authentication Strategy

### Custom JWT Authentication

**Why not Supabase?**
- Workers have limited Node.js compatibility
- Better performance with native JWT libraries
- Full control over session management
- Works seamlessly with Workers KV

**Implementation:**
- `@tsndr/cloudflare-worker-jwt` for signing/verification
- Sessions stored in Workers KV
- 24-hour token expiration
- Refresh token support

## Performance Optimizations

### Edge Caching Strategy
1. **L1 Cache**: Workers runtime cache (in-memory)
2. **L2 Cache**: Workers KV (distributed)
3. **L3 Cache**: Cloudflare CDN (for static assets)

### Availability Caching
- Cache availability for 5 minutes
- Invalidate on booking creation/cancellation
- Pre-warm cache for popular providers
- Regional edge caching

### Database Optimization
- Composite indexes for conflict checking
- Text-based timestamps for fast comparison
- Prepared statements for query plan caching
- Read replicas across regions (D1 automatic)

## Migration from PostgreSQL to D1

### Schema Changes

| PostgreSQL | D1 (SQLite) | Notes |
|------------|-------------|-------|
| UUID (uuid) | TEXT | Use crypto.randomUUID() |
| TIMESTAMP WITH TIME ZONE | TEXT | ISO 8601 format |
| JSONB | TEXT | JSON.stringify/parse |
| DECIMAL | REAL | Floating point |
| EXCLUSION constraints | Durable Objects | Application-level locking |
| Serial isolation | DO coordination | Strong consistency via DO |

### Data Migration Process

1. **Export PostgreSQL data** to JSON
2. **Transform timestamps** to ISO 8601 strings
3. **Convert UUIDs** to lowercase hex strings
4. **Flatten JSONB** to JSON strings
5. **Import to D1** via batch inserts

## Cost Analysis

### Cloudflare Pricing (Estimated for MVP)

**Workers:**
- Free: 100,000 requests/day
- Paid: $5/10M requests

**D1:**
- Free: 5M reads, 100K writes/day
- Paid: $0.50/1M additional reads

**Durable Objects:**
- Free: 1M requests/month
- Paid: $0.15/M requests

**KV:**
- Free: 100K reads, 1K writes/day
- Paid: $0.50/M reads

**R2:**
- Free: 10GB storage
- No egress fees

**Estimated Monthly Cost (10K bookings/month):**
- Workers: ~$0 (under free tier)
- D1: ~$0 (under free tier)
- Durable Objects: ~$5
- KV: ~$0 (under free tier)
- R2: ~$0 (under free tier)
- **Total: ~$5/month** for MVP

Compare to traditional hosting:
- AWS/DigitalOcean: $50-100/month
- Heroku: $25-50/month

## Deployment

### Wrangler CLI Setup

```bash
# Install Wrangler
npm install -g wrangler

# Login to Cloudflare
wrangler login

# Create D1 database
wrangler d1 create schedly-db

# Create KV namespace
wrangler kv:namespace create CACHE

# Deploy Workers
wrangler deploy
```

### CI/CD with GitHub Actions

```yaml
name: Deploy to Cloudflare
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          command: deploy
```

## Limitations & Trade-offs

### What We Lose

1. **Complex SQL queries** - No window functions, CTEs limited
2. **Database triggers** - Must handle in application code
3. **Long-running processes** - 10ms CPU limit per request
4. **Large transactions** - Must batch large operations
5. **Some Node.js libraries** - Limited compatibility

### Mitigations

1. **Pre-compute aggregations** and cache results
2. **Use Cloudflare Queues** for background processing
3. **Implement optimistic locking** for conflict detection
4. **Use Durable Objects** for stateful operations
5. **Choose Workers-compatible** libraries

## Security Considerations

### Built-in Protections

- **DDoS Protection**: Automatic at Cloudflare edge
- **Rate Limiting**: Workers KV-based implementation
- **WAF**: Web Application Firewall included
- **SSL/TLS**: Automatic with Cloudflare

### Application Security

- **JWT tokens** with short expiration
- **SQL injection prevention**: Prepared statements
- **XSS protection**: Content Security Policy headers
- **CSRF protection**: SameSite cookies
- **Secrets management**: Cloudflare environment variables

## Monitoring & Observability

### Cloudflare Analytics

- Request volume and latency
- Error rates and types
- Cache hit rates
- D1 query performance

### Custom Logging

```typescript
// Structured logging to console
console.log(JSON.stringify({
  timestamp: new Date().toISOString(),
  level: 'info',
  message: 'Booking created',
  appointmentId: '...',
  providerId: '...',
}));
```

### Error Tracking

- **Sentry** integration for Workers
- **Cloudflare Workers Analytics Engine**
- **Custom metrics** via Workers Analytics

## Next Steps

1. **Implement Booking Durable Object** (highest priority)
2. **Set up D1 schema and migrations**
3. **Build Hono API with core endpoints**
4. **Implement JWT authentication**
5. **Deploy Next.js to Cloudflare Pages**
6. **Set up Cloudflare Queues for notifications**
7. **Performance testing and optimization**

## Resources

- [Cloudflare Workers Docs](https://developers.cloudflare.com/workers/)
- [Durable Objects Guide](https://developers.cloudflare.com/durable-objects/)
- [D1 Database Docs](https://developers.cloudflare.com/d1/)
- [Hono Framework](https://hono.dev/)
- [Workers Examples](https://github.com/cloudflare/workers-sdk)

---

This architecture delivers exceptional performance (sub-100ms globally) at a fraction of traditional hosting costs while maintaining the booking integrity guarantees required for a production scheduling system.
