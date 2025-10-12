# Schedly Quick Start Guide

## Prerequisites

You need accounts for:
- **Stripe** (for payments): https://stripe.com
- **SendGrid** (for emails): https://sendgrid.com
- Or use test mode without these initially

## Step 1: Configure Secrets

```bash
cd /Users/campbell/source/schedly/workers/api

# Generate a strong JWT secret
echo "$(openssl rand -base64 32)" | wrangler secret put JWT_SECRET

# Stripe keys (get from https://dashboard.stripe.com/test/apikeys)
echo "sk_test_your_stripe_secret_key" | wrangler secret put STRIPE_SECRET_KEY

# Stripe webhook secret (create webhook first at https://dashboard.stripe.com/test/webhooks)
# Point webhook to: https://schedly-api.whitelake.workers.dev/api/webhooks/stripe
echo "whsec_your_webhook_secret" | wrangler secret put STRIPE_WEBHOOK_SECRET

# SendGrid API key (get from https://app.sendgrid.com/settings/api_keys)
echo "SG.your_sendgrid_api_key" | wrangler secret put SENDGRID_API_KEY

# Twilio (optional, for SMS notifications)
echo "ACxxxxx" | wrangler secret put TWILIO_ACCOUNT_SID
echo "your_twilio_token" | wrangler secret put TWILIO_AUTH_TOKEN
echo "+15551234567" | wrangler secret put TWILIO_PHONE_NUMBER
```

## Step 2: Test the API

### Check Health

```bash
curl https://schedly-api.whitelake.workers.dev/health
```

Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2025-10-12T01:49:58.771Z",
  "environment": "production"
}
```

### Register a User

```bash
curl -X POST https://schedly-api.whitelake.workers.dev/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "provider@example.com",
    "password": "SecurePassword123!",
    "firstName": "John",
    "lastName": "Doe"
  }'
```

Expected response:
```json
{
  "user": {
    "id": "clx...",
    "email": "provider@example.com",
    "firstName": "John",
    "lastName": "Doe"
  },
  "accessToken": "eyJhbGc..."
}
```

Save the `accessToken` - you'll need it for authenticated requests!

### Login

```bash
curl -X POST https://schedly-api.whitelake.workers.dev/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "provider@example.com",
    "password": "SecurePassword123!"
  }'
```

## Step 3: Set Up a Provider

### Create Provider Profile

```bash
# Use the token from login/register
TOKEN="your_access_token_here"

curl -X POST https://schedly-api.whitelake.workers.dev/api/providers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "displayName": "Dr. John Doe",
    "bio": "Experienced consultant with 10 years in the field",
    "timezone": "America/New_York"
  }'
```

Expected response:
```json
{
  "id": "prov_...",
  "userId": "clx...",
  "displayName": "Dr. John Doe",
  "bio": "Experienced consultant with 10 years in the field",
  "timezone": "America/New_York",
  "isActive": true
}
```

## Step 4: Create a Service

```bash
curl -X POST https://schedly-api.whitelake.workers.dev/api/services \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "30-Minute Consultation",
    "description": "Quick consultation call",
    "durationMinutes": 30,
    "price": 50.00,
    "currency": "USD",
    "requiresPayment": true,
    "maxAdvanceDays": 30,
    "minAdvanceHours": 24,
    "bufferBeforeMinutes": 5,
    "bufferAfterMinutes": 5
  }'
```

Expected response:
```json
{
  "id": "serv_...",
  "name": "30-Minute Consultation",
  "durationMinutes": 30,
  "price": 50.00,
  "currency": "USD"
}
```

## Step 5: Set Availability

```bash
# Set Monday-Friday 9 AM - 5 PM availability
curl -X POST https://schedly-api.whitelake.workers.dev/api/providers/YOUR_PROVIDER_ID/availability \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "rules": [
      {"dayOfWeek": 1, "startTime": "09:00", "endTime": "17:00", "isActive": true},
      {"dayOfWeek": 2, "startTime": "09:00", "endTime": "17:00", "isActive": true},
      {"dayOfWeek": 3, "startTime": "09:00", "endTime": "17:00", "isActive": true},
      {"dayOfWeek": 4, "startTime": "09:00", "endTime": "17:00", "isActive": true},
      {"dayOfWeek": 5, "startTime": "09:00", "endTime": "17:00", "isActive": true}
    ]
  }'
```

## Step 6: Check Available Slots

```bash
# Get available slots for the next 7 days
curl "https://schedly-api.whitelake.workers.dev/api/availability/YOUR_PROVIDER_ID?serviceId=YOUR_SERVICE_ID&startDate=2025-10-12T00:00:00Z&endDate=2025-10-19T00:00:00Z&timezone=America/New_York"
```

Expected response:
```json
{
  "slots": [
    {
      "startTime": "2025-10-13T13:00:00.000Z",
      "endTime": "2025-10-13T13:30:00.000Z",
      "available": true
    },
    {
      "startTime": "2025-10-13T13:30:00.000Z",
      "endTime": "2025-10-13T14:00:00.000Z",
      "available": true
    }
  ]
}
```

## Step 7: Create a Booking

```bash
# As a client (register a new client user first, or use existing)
CLIENT_TOKEN="client_access_token"

curl -X POST https://schedly-api.whitelake.workers.dev/api/bookings \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $CLIENT_TOKEN" \
  -d '{
    "providerId": "YOUR_PROVIDER_ID",
    "serviceId": "YOUR_SERVICE_ID",
    "startTime": "2025-10-13T13:00:00Z",
    "endTime": "2025-10-13T13:30:00Z",
    "timezone": "America/New_York",
    "notes": "Looking forward to discussing my project",
    "paymentMethodId": "pm_test_card_visa"
  }'
```

Expected response:
```json
{
  "appointment": {
    "id": "appt_...",
    "providerId": "prov_...",
    "clientId": "client_...",
    "serviceId": "serv_...",
    "status": "scheduled",
    "startTime": "2025-10-13T13:00:00.000Z",
    "endTime": "2025-10-13T13:30:00.000Z"
  },
  "paymentClientSecret": "pi_xxx_secret_yyy"
}
```

## Step 8: View Your Bookings

```bash
# As provider - see your appointments
curl https://schedly-api.whitelake.workers.dev/api/bookings?providerId=YOUR_PROVIDER_ID \
  -H "Authorization: Bearer $TOKEN"

# As client - see your bookings
curl https://schedly-api.whitelake.workers.dev/api/bookings?clientId=YOUR_CLIENT_ID \
  -H "Authorization: Bearer $CLIENT_TOKEN"
```

## Step 9: Cancel a Booking

```bash
curl -X DELETE https://schedly-api.whitelake.workers.dev/api/bookings/APPOINTMENT_ID \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "Schedule conflict"
  }'
```

## Using with Frontend

### Install Dependencies

```bash
cd /Users/campbell/source/schedly/apps/web
npm install
```

### Configure Environment

Create `apps/web/.env.local`:

```bash
NEXT_PUBLIC_API_URL=https://schedly-api.whitelake.workers.dev/api
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_key
```

### Run Development Server

```bash
npm run dev
```

Visit http://localhost:3000 to use the frontend!

## Testing with Stripe

### Test Cards

Use these test cards (no real charges):

- **Success**: `4242 4242 4242 4242`
- **Decline**: `4000 0000 0000 0002`
- **Requires Auth**: `4000 0025 0000 3155`

Any future expiration date and any 3-digit CVC work.

## Monitoring

### View Logs

```bash
# API Worker logs
wrangler tail schedly-api

# Booking Coordinator logs
wrangler tail schedly-booking-coordinator

# Notification Worker logs
wrangler tail schedly-notification-worker
```

### Check Database

```bash
cd /Users/campbell/source/schedly/workers/api

# Query users
wrangler d1 execute schedly-db --command="SELECT * FROM users LIMIT 10"

# Query appointments
wrangler d1 execute schedly-db --command="SELECT * FROM appointments LIMIT 10"

# Check booking locks
wrangler d1 execute schedly-db --command="SELECT * FROM booking_locks"
```

## Troubleshooting

### "Unauthorized" errors

Make sure you're including the Bearer token:
```bash
-H "Authorization: Bearer YOUR_TOKEN_HERE"
```

### "Time slot not available"

The slot might be:
1. Already booked
2. Outside provider availability hours
3. Within the minimum advance booking window
4. Beyond the maximum advance booking days

### Payment failing

1. Check Stripe test keys are correct
2. Verify webhook is configured
3. Use test card numbers from Stripe docs

### No email notifications

1. Verify SendGrid API key is set
2. Check sender email is verified in SendGrid
3. View logs: `wrangler tail schedly-notification-worker`

## Production Checklist

Before going live:

- [ ] Replace test Stripe keys with live keys
- [ ] Set strong JWT_SECRET
- [ ] Configure custom domain
- [ ] Set up monitoring/alerting
- [ ] Test the complete booking flow
- [ ] Verify email delivery
- [ ] Test cancellation and refunds
- [ ] Add rate limiting (already configured)
- [ ] Review security headers

## API Documentation

Full API documentation available at:
- Swagger/OpenAPI: Coming soon
- Postman Collection: Coming soon

## Support

- **Issues**: https://github.com/ie-junky/schedly/issues
- **Discussions**: https://github.com/ie-junky/schedly/discussions

---

🎉 Your booking system is ready to use! Start by registering a provider and creating your first service.
