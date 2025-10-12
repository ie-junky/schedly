# Deploying Schedly to Cloudflare

Complete guide for deploying Schedly to Cloudflare's infrastructure.

## Prerequisites

1. **Cloudflare Account** - Sign up at https://dash.cloudflare.com
2. **Wrangler CLI** - Install with `npm install -g wrangler`
3. **Node.js 18+** and `npm` or `pnpm`
4. **Domain** (optional but recommended)

## Step 1: Install Wrangler and Login

```bash
# Install Wrangler globally
npm install -g wrangler

# Login to Cloudflare
wrangler login
```

## Step 2: Create Cloudflare Resources

### 2.1 Create D1 Database

```bash
cd workers/api
wrangler d1 create schedly-db
```

Copy the database ID from the output and update `workers/api/wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "schedly-db"
database_id = "YOUR_DATABASE_ID_HERE"
```

### 2.2 Create KV Namespaces

```bash
# For caching
wrangler kv:namespace create "CACHE"

# For sessions
wrangler kv:namespace create "SESSIONS"
```

Update `wrangler.toml` with the namespace IDs.

### 2.3 Create R2 Bucket

```bash
wrangler r2 bucket create schedly-storage
```

### 2.4 Create Queue

```bash
wrangler queues create notification-queue
```

## Step 3: Initialize Database Schema

```bash
cd workers/api

# Apply schema to D1
wrangler d1 execute schedly-db --file=schema.sql
```

## Step 4: Configure Environment Variables

### 4.1 Local Development

Create `workers/api/.dev.vars`:

```bash
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
SENDGRID_API_KEY=SG....
SENDGRID_FROM_EMAIL=noreply@schedly.com
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=+1...
```

### 4.2 Production

Set secrets for production:

```bash
cd workers/api

# JWT secret
echo "your-production-jwt-secret" | wrangler secret put JWT_SECRET

# Stripe keys
echo "sk_live_..." | wrangler secret put STRIPE_SECRET_KEY
echo "whsec_..." | wrangler secret put STRIPE_WEBHOOK_SECRET

# SendGrid
echo "SG...." | wrangler secret put SENDGRID_API_KEY

# Twilio (if using SMS)
echo "AC..." | wrangler secret put TWILIO_ACCOUNT_SID
echo "..." | wrangler secret put TWILIO_AUTH_TOKEN
```

## Step 5: Deploy Durable Objects

**IMPORTANT**: Deploy Durable Objects first, before the API Worker.

```bash
cd workers/booking-coordinator

# Install dependencies
npm install

# Deploy
wrangler deploy
```

## Step 6: Deploy API Worker

```bash
cd workers/api

# Install dependencies
npm install

# Deploy
wrangler deploy
```

Your API will be available at: `https://schedly-api.YOUR_SUBDOMAIN.workers.dev`

## Step 7: Deploy Notification Worker

```bash
cd workers/notification-worker

# Install dependencies
npm install

# Deploy
wrangler deploy
```

## Step 8: Deploy Frontend to Cloudflare Pages

### 8.1 Via Wrangler

```bash
cd apps/web

# Install dependencies
npm install

# Build
npm run build

# Deploy to Pages
wrangler pages deploy out --project-name=schedly
```

### 8.2 Via GitHub Integration (Recommended)

1. Go to **Cloudflare Dashboard** → **Pages**
2. Click **Create a project** → **Connect to Git**
3. Select your `schedly` repository
4. Configure build settings:
   - **Build command**: `cd apps/web && npm install && npm run build`
   - **Build output directory**: `apps/web/out`
   - **Root directory**: `/`
5. Add environment variables:
   - `NEXT_PUBLIC_API_URL`: Your Workers API URL
   - `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`: `pk_live_...` or `pk_test_...`
6. Click **Save and Deploy**

## Step 9: Configure Custom Domain (Optional)

### For Workers (API)

```bash
# Add custom domain to your API Worker
wrangler route add "api.schedly.com/*" schedly-api

# Or via Cloudflare Dashboard:
# Workers → schedly-api → Triggers → Add Custom Domain
```

### For Pages (Frontend)

1. Go to **Pages** → **schedly** → **Custom domains**
2. Click **Set up a custom domain**
3. Enter your domain (e.g., `schedly.com`)
4. Follow DNS configuration instructions

## Step 10: Set Up Stripe Webhooks

1. Go to **Stripe Dashboard** → **Developers** → **Webhooks**
2. Click **Add endpoint**
3. Endpoint URL: `https://your-api-domain.com/api/webhooks/stripe`
4. Select events:
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `charge.refunded`
5. Copy the **Signing secret** and add it to your Worker secrets

## Step 11: Verify Deployment

Test your deployment:

```bash
# Health check
curl https://your-api-domain.com/health

# Test authentication
curl -X POST https://your-api-domain.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'

# Visit your frontend
open https://your-frontend-domain.com
```

## Local Development

### Run All Services Locally

```bash
# Terminal 1: API Worker
cd workers/api
wrangler dev

# Terminal 2: Booking Coordinator
cd workers/booking-coordinator
wrangler dev --name booking-coordinator

# Terminal 3: Frontend
cd apps/web
npm run dev
```

### Access Local Services

- **Frontend**: http://localhost:3000
- **API**: http://localhost:8787
- **D1 Console**: Run `wrangler d1 execute schedly-db --command="SELECT * FROM users"`

## Monitoring & Logs

### View Worker Logs

```bash
# Real-time logs
wrangler tail schedly-api

# Specific time range
wrangler tail schedly-api --since 10m
```

### Cloudflare Analytics

1. Go to **Cloudflare Dashboard** → **Workers**
2. Click on your worker → **Metrics**
3. View:
   - Requests per second
   - Error rate
   - CPU time
   - Success rate

## Troubleshooting

### Issue: "Durable Object binding not found"

**Solution**: Make sure you deployed the Durable Object Worker before the API Worker.

```bash
cd workers/booking-coordinator
wrangler deploy
```

### Issue: "Database not found"

**Solution**: Verify the database ID in `wrangler.toml` matches your D1 database.

```bash
wrangler d1 list
```

### Issue: "KV namespace not found"

**Solution**: Create the KV namespace and update `wrangler.toml`:

```bash
wrangler kv:namespace create "CACHE"
```

### Issue: "CORS errors from frontend"

**Solution**: Ensure your Workers API includes CORS headers and your frontend domain is whitelisted.

### Issue: "Payment webhooks failing"

**Solution**:
1. Verify webhook signature verification is working
2. Check Stripe webhook logs in Stripe Dashboard
3. Ensure webhook secret is correctly set in Worker secrets

## Database Migrations

### Create a New Migration

```sql
-- migration-001.sql
ALTER TABLE services ADD COLUMN booking_url TEXT;
```

### Apply Migration

```bash
wrangler d1 execute schedly-db --file=migrations/migration-001.sql
```

## Cost Estimation

### Free Tier Limits

- **Workers**: 100,000 requests/day
- **D1**: 5M row reads, 100K row writes/day
- **KV**: 100,000 read operations/day
- **Pages**: Unlimited requests
- **R2**: 10GB storage, 1M Class A ops, 10M Class B ops/month

### Estimated Monthly Cost (10K bookings/month)

- Workers: **$0** (within free tier)
- D1: **$0** (within free tier)
- Durable Objects: **~$5-10** (main cost)
- KV: **$0** (within free tier)
- Pages: **$0**
- R2: **$0** (within free tier)

**Total**: **~$5-10/month** for MVP scale

## Security Checklist

- [ ] JWT secret is strong and secure
- [ ] All API secrets are set via `wrangler secret put`
- [ ] CORS is configured correctly
- [ ] Rate limiting is enabled
- [ ] Stripe webhooks verify signatures
- [ ] Custom domain has SSL/TLS
- [ ] Database doesn't contain test data
- [ ] Error messages don't leak sensitive info
- [ ] Authentication middleware is applied to protected routes

## CI/CD with GitHub Actions

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Cloudflare
on:
  push:
    branches: [main]

jobs:
  deploy-workers:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Deploy Booking Coordinator
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          workingDirectory: workers/booking-coordinator
          command: deploy

      - name: Deploy API Worker
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          workingDirectory: workers/api
          command: deploy

      - name: Deploy Notification Worker
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          workingDirectory: workers/notification-worker
          command: deploy

  deploy-pages:
    runs-on: ubuntu-latest
    needs: deploy-workers
    steps:
      - uses: actions/checkout@v3

      - name: Build and Deploy to Pages
        uses: cloudflare/pages-action@v1
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          projectName: schedly
          directory: apps/web/out
          gitHubToken: ${{ secrets.GITHUB_TOKEN }}
```

## Support

For issues or questions:
- **Cloudflare Workers**: https://developers.cloudflare.com/workers/
- **Community Discord**: https://discord.cloudflare.com
- **Documentation**: See `/CLOUDFLARE_ARCHITECTURE.md`

---

Your Schedly instance is now running on Cloudflare's global edge network! 🚀
