/**
 * Schedly API Worker
 * Main API gateway using Hono framework
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { timing } from 'hono/timing';
import { jwt } from 'hono/jwt';

// Import route handlers
import { authRoutes } from './routes/auth';
import { bookingRoutes } from './routes/bookings';
import { availabilityRoutes } from './routes/availability';
import { providerRoutes } from './routes/providers';
import { providerMeRoutes } from './routes/provider-me';
import { serviceRoutes } from './routes/services';
import { paymentRoutes } from './routes/payments';
import { userRoutes } from './routes/users';
import { dashboardRoutes } from './routes/dashboard';
import { appointmentRoutes } from './routes/appointments';

// Import middleware
import { errorHandler } from './middleware/error';
import { rateLimiter } from './middleware/rate-limit';

// Types
export interface Env {
  // D1 Database
  DB: D1Database;

  // Durable Objects
  BOOKING_COORDINATOR: DurableObjectNamespace;

  // KV Namespaces
  CACHE: KVNamespace;
  SESSIONS: KVNamespace;
  RATE_LIMIT: KVNamespace;

  // R2 Buckets
  AVATARS: R2Bucket;
  DOCUMENTS: R2Bucket;

  // Queues
  NOTIFICATION_QUEUE: Queue;
  SYNC_QUEUE: Queue;

  // Environment variables
  JWT_SECRET: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  SENDGRID_API_KEY: string;
  TWILIO_ACCOUNT_SID: string;
  TWILIO_AUTH_TOKEN: string;
  TWILIO_FROM_NUMBER: string;
  APP_URL: string;
  ENVIRONMENT: string;
}

export interface Variables {
  user?: {
    id: string;
    email: string;
    role: string;
  };
  requestId: string;
}

// Create Hono app with typed environment and variables
const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Global middleware
app.use('*', timing());
app.use('*', logger());

// CORS configuration
app.use('*', cors({
  origin: (origin) => {
    // Allow requests from our frontend domains
    const allowedOrigins = [
      'http://localhost:3000',
      'https://schedly.com',
      'https://www.schedly.com',
      'https://app.schedly.com'
    ];

    if (!origin) return null;

    // Allow all Cloudflare Pages deployments (*.schedly-web.pages.dev)
    if (origin.endsWith('.schedly-web.pages.dev') || origin === 'https://schedly-web.pages.dev') {
      return origin;
    }

    return allowedOrigins.includes(origin) ? origin : null;
  },
  allowHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Timezone'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  exposeHeaders: ['X-Request-ID', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  credentials: true,
  maxAge: 86400,
}));

// Request ID middleware
app.use('*', async (c, next) => {
  const requestId = c.req.header('X-Request-ID') || crypto.randomUUID();
  c.set('requestId', requestId);
  c.header('X-Request-ID', requestId);
  await next();
});

// Rate limiting middleware (applied globally except for auth endpoints)
app.use('/api/*', rateLimiter());

// Health check endpoint
app.get('/health', (c) => {
  return c.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    environment: c.env.ENVIRONMENT || 'development'
  });
});

// API version endpoint
app.get('/api/version', (c) => {
  return c.json({
    version: '1.0.0',
    api: 'schedly-cloudflare',
    features: {
      bookings: true,
      payments: true,
      notifications: true,
      durableObjects: true
    }
  });
});

// Protected routes middleware (all routes except auth)
app.use('/api/*', async (c, next) => {
  const path = new URL(c.req.url).pathname;

  // Skip auth for public endpoints
  const publicPaths = [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/refresh',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/providers', // Public provider listings
    '/api/services', // Public service listings
  ];

  if (publicPaths.some(p => path.startsWith(p))) {
    return next();
  }

  // Verify JWT token
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  try {
    const token = authHeader.substring(7);
    const payload = await jwt({ secret: c.env.JWT_SECRET })(c, async () => {});

    // Verify token hasn't been revoked
    const session = await c.env.SESSIONS.get(`session:${payload.jti}`);
    if (!session) {
      return c.json({ error: 'Session expired' }, 401);
    }

    // Set user context
    c.set('user', {
      id: payload.sub as string,
      email: payload.email as string,
      role: payload.role as string
    });

    await next();
  } catch (error) {
    return c.json({ error: 'Invalid token' }, 401);
  }
});

// Mount route handlers
app.route('/api/auth', authRoutes);
app.route('/api/bookings', bookingRoutes);
app.route('/api/availability', availabilityRoutes);
app.route('/api/providers/me', providerMeRoutes);
app.route('/api/providers', providerRoutes);
app.route('/api/services', serviceRoutes);
app.route('/api/payments', paymentRoutes);
app.route('/api/users', userRoutes);
app.route('/api/dashboard', dashboardRoutes);
app.route('/api/appointments', appointmentRoutes);

// Stripe webhook endpoint (raw body required)
app.post('/webhooks/stripe', async (c) => {
  const signature = c.req.header('stripe-signature');
  if (!signature) {
    return c.json({ error: 'Missing signature' }, 400);
  }

  const body = await c.req.raw.text();

  // Verify webhook signature
  const crypto = await import('node:crypto');
  const expectedSignature = crypto
    .createHmac('sha256', c.env.STRIPE_WEBHOOK_SECRET)
    .update(body)
    .digest('hex');

  if (signature !== expectedSignature) {
    return c.json({ error: 'Invalid signature' }, 400);
  }

  const event = JSON.parse(body);

  // Handle different event types
  switch (event.type) {
    case 'payment_intent.succeeded':
      await handlePaymentSuccess(c.env, event.data.object);
      break;
    case 'payment_intent.payment_failed':
      await handlePaymentFailure(c.env, event.data.object);
      break;
    case 'charge.refunded':
      await handleRefund(c.env, event.data.object);
      break;
    default:
      console.log(`Unhandled event type: ${event.type}`);
  }

  return c.json({ received: true });
});

// Error handler
app.onError(errorHandler);

// 404 handler
app.notFound((c) => {
  return c.json({
    error: 'Not Found',
    message: 'The requested resource does not exist',
    path: c.req.path
  }, 404);
});

// Webhook handlers
async function handlePaymentSuccess(env: Env, paymentIntent: any) {
  // Update payment status
  await env.DB.prepare(`
    UPDATE payments
    SET status = 'COMPLETED',
        stripe_charge_id = ?,
        updated_at = datetime('now')
    WHERE stripe_payment_intent_id = ?
  `).bind(paymentIntent.charges.data[0].id, paymentIntent.id).run();

  // Get appointment details
  const payment = await env.DB.prepare(`
    SELECT appointment_id FROM payments
    WHERE stripe_payment_intent_id = ?
  `).bind(paymentIntent.id).first();

  if (payment) {
    // Update appointment status to confirmed
    await env.DB.prepare(`
      UPDATE appointments
      SET status = 'CONFIRMED',
          updated_at = datetime('now')
      WHERE id = ?
    `).bind(payment.appointment_id).run();

    // Queue confirmation notification
    await env.NOTIFICATION_QUEUE.send({
      type: 'payment_confirmation',
      appointmentId: payment.appointment_id
    });
  }
}

async function handlePaymentFailure(env: Env, paymentIntent: any) {
  // Update payment status
  await env.DB.prepare(`
    UPDATE payments
    SET status = 'FAILED',
        updated_at = datetime('now')
    WHERE stripe_payment_intent_id = ?
  `).bind(paymentIntent.id).run();

  // Queue failure notification
  const payment = await env.DB.prepare(`
    SELECT appointment_id FROM payments
    WHERE stripe_payment_intent_id = ?
  `).bind(paymentIntent.id).first();

  if (payment) {
    await env.NOTIFICATION_QUEUE.send({
      type: 'payment_failed',
      appointmentId: payment.appointment_id
    });
  }
}

async function handleRefund(env: Env, charge: any) {
  // Update payment status
  await env.DB.prepare(`
    UPDATE payments
    SET status = 'REFUNDED',
        refund_amount = ?,
        refunded_at = datetime('now'),
        updated_at = datetime('now')
    WHERE stripe_charge_id = ?
  `).bind(charge.amount_refunded / 100, charge.id).run();

  // Queue refund notification
  const payment = await env.DB.prepare(`
    SELECT appointment_id FROM payments
    WHERE stripe_charge_id = ?
  `).bind(charge.id).first();

  if (payment) {
    await env.NOTIFICATION_QUEUE.send({
      type: 'refund_processed',
      appointmentId: payment.appointment_id
    });
  }
}

// Export the worker
export default {
  fetch: app.fetch,
};