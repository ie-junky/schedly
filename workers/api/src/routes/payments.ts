/**
 * Payment routes
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { Env, Variables, CreatePaymentIntentRequestSchema, RefundPaymentRequestSchema } from '../types';
import { authMiddleware, requireOwnership } from '../middleware/auth';
import { PaymentError } from '../middleware/error';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Apply auth middleware to all payment routes
app.use('*', authMiddleware());

// Create payment intent
app.post('/intent', zValidator('json', CreatePaymentIntentRequestSchema), async (c) => {
  const user = c.get('user');
  const { appointmentId, paymentMethodId } = c.req.valid('json');

  // Get appointment and verify ownership
  const appointment = await c.env.DB.prepare(`
    SELECT a.*, s.price, s.currency, s.requires_payment
    FROM appointments a
    JOIN services s ON a.service_id = s.id
    WHERE a.id = ? AND a.client_id = ?
  `).bind(appointmentId, user!.id).first<any>();

  if (!appointment) {
    return c.json({ error: 'Appointment not found' }, 404);
  }

  if (!appointment.requires_payment) {
    return c.json({ error: 'Service does not require payment' }, 400);
  }

  // Check if payment already exists
  const existingPayment = await c.env.DB.prepare(`
    SELECT * FROM payments
    WHERE appointment_id = ? AND status IN ('COMPLETED', 'PROCESSING')
  `).bind(appointmentId).first();

  if (existingPayment) {
    return c.json({ error: 'Payment already exists for this appointment' }, 400);
  }

  // Create Stripe payment intent
  const response = await fetch('https://api.stripe.com/v1/payment_intents', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${c.env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      amount: String(Math.round(appointment.price * 100)),
      currency: appointment.currency.toLowerCase(),
      payment_method: paymentMethodId,
      customer: user!.id,
      metadata: JSON.stringify({
        appointment_id: appointmentId,
        user_id: user!.id
      }),
      confirm: 'true',
      return_url: `${c.env.APP_URL}/appointments/${appointmentId}/success`
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new PaymentError(error.error?.message || 'Payment failed');
  }

  const paymentIntent = await response.json();

  // Create payment record
  await c.env.DB.prepare(`
    INSERT INTO payments (
      id, appointment_id, amount, currency, status,
      stripe_payment_intent_id, stripe_customer_id,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
  `).bind(
    crypto.randomUUID(),
    appointmentId,
    appointment.price,
    appointment.currency,
    paymentIntent.status === 'succeeded' ? 'COMPLETED' : 'PROCESSING',
    paymentIntent.id,
    user!.id
  ).run();

  return c.json({
    success: true,
    data: {
      clientSecret: paymentIntent.client_secret,
      status: paymentIntent.status
    }
  });
});

// Get payment status
app.get('/appointments/:appointmentId', requireOwnership(), async (c) => {
  const appointmentId = c.req.param('appointmentId');

  const payment = await c.env.DB.prepare(`
    SELECT * FROM payments WHERE appointment_id = ?
  `).bind(appointmentId).first();

  if (!payment) {
    return c.json({ error: 'Payment not found' }, 404);
  }

  return c.json({
    success: true,
    data: payment
  });
});

// Process refund
app.post('/appointments/:appointmentId/refund', requireOwnership(), zValidator('json', RefundPaymentRequestSchema), async (c) => {
  const appointmentId = c.req.param('appointmentId');
  const { reason, amount } = c.req.valid('json');

  // Get payment record
  const payment = await c.env.DB.prepare(`
    SELECT * FROM payments
    WHERE appointment_id = ? AND status = 'COMPLETED'
  `).bind(appointmentId).first<any>();

  if (!payment) {
    return c.json({ error: 'No completed payment found for this appointment' }, 404);
  }

  // Process refund through Stripe
  const refundAmount = amount ? Math.round(amount * 100) : undefined;

  const response = await fetch('https://api.stripe.com/v1/refunds', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${c.env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      payment_intent: payment.stripe_payment_intent_id,
      ...(refundAmount && { amount: String(refundAmount) }),
      ...(reason && { reason: reason })
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new PaymentError(error.error?.message || 'Refund failed');
  }

  const refund = await response.json();

  // Update payment record
  await c.env.DB.prepare(`
    UPDATE payments
    SET status = 'REFUNDED',
        refund_amount = ?,
        refund_reason = ?,
        refunded_at = datetime('now'),
        updated_at = datetime('now')
    WHERE id = ?
  `).bind(
    refund.amount / 100,
    reason || null,
    payment.id
  ).run();

  return c.json({
    success: true,
    data: {
      refundId: refund.id,
      amount: refund.amount / 100,
      status: refund.status
    }
  });
});

// Get payment methods
app.get('/methods', async (c) => {
  const user = c.get('user');

  // Get customer's payment methods from Stripe
  const response = await fetch(`https://api.stripe.com/v1/payment_methods?customer=${user!.id}&type=card`, {
    headers: {
      'Authorization': `Bearer ${c.env.STRIPE_SECRET_KEY}`,
    }
  });

  if (!response.ok) {
    const error = await response.json();
    throw new PaymentError(error.error?.message || 'Failed to fetch payment methods');
  }

  const { data } = await response.json();

  return c.json({
    success: true,
    data: data.map((method: any) => ({
      id: method.id,
      brand: method.card.brand,
      last4: method.card.last4,
      expMonth: method.card.exp_month,
      expYear: method.card.exp_year
    }))
  });
});

// Add payment method
app.post('/methods', async (c) => {
  const user = c.get('user');
  const { paymentMethodId } = await c.req.json() as any;

  // Attach payment method to customer
  const response = await fetch(`https://api.stripe.com/v1/payment_methods/${paymentMethodId}/attach`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${c.env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      customer: user!.id
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new PaymentError(error.error?.message || 'Failed to add payment method');
  }

  const paymentMethod = await response.json();

  return c.json({
    success: true,
    data: {
      id: paymentMethod.id,
      brand: paymentMethod.card.brand,
      last4: paymentMethod.card.last4,
      expMonth: paymentMethod.card.exp_month,
      expYear: paymentMethod.card.exp_year
    }
  });
});

// Remove payment method
app.delete('/methods/:id', async (c) => {
  const user = c.get('user');
  const methodId = c.req.param('id');

  // Detach payment method
  const response = await fetch(`https://api.stripe.com/v1/payment_methods/${methodId}/detach`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${c.env.STRIPE_SECRET_KEY}`,
    }
  });

  if (!response.ok) {
    const error = await response.json();
    throw new PaymentError(error.error?.message || 'Failed to remove payment method');
  }

  return c.json({ success: true });
});

export const paymentRoutes = app;