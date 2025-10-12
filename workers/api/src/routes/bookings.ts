/**
 * Booking routes
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { Env, Variables, CreateBookingRequestSchema, CancelBookingRequestSchema, RescheduleBookingRequestSchema } from '../types';
import { BookingService } from '../services/booking.service';
import { authMiddleware, requireOwnership } from '../middleware/auth';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Apply auth middleware to all booking routes
app.use('*', authMiddleware());

// Create a new booking
app.post('/', zValidator('json', CreateBookingRequestSchema), async (c) => {
  const user = c.get('user');
  const data = c.req.valid('json');

  const bookingService = new BookingService(c.env);
  const result = await bookingService.createBooking(user!.id, data);

  return c.json({
    success: true,
    data: result
  }, 201);
});

// Get user's bookings
app.get('/', async (c) => {
  const user = c.get('user');

  const status = c.req.query('status');
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');
  const page = parseInt(c.req.query('page') || '1');
  const limit = parseInt(c.req.query('limit') || '20');

  const bookingService = new BookingService(c.env);
  const appointments = await bookingService.getUserAppointments(user!.id, user!.role, {
    status: status as any,
    startDate,
    endDate,
    page,
    limit
  });

  return c.json({
    success: true,
    data: appointments
  });
});

// Get a specific booking
app.get('/:id', requireOwnership(), async (c) => {
  const appointmentId = c.req.param('id');

  const appointment = await c.env.DB.prepare(`
    SELECT
      a.*,
      p.display_name as provider_name,
      p.avatar_url as provider_avatar,
      p.bio as provider_bio,
      u.first_name as client_first_name,
      u.last_name as client_last_name,
      u.email as client_email,
      u.phone as client_phone,
      s.name as service_name,
      s.description as service_description,
      s.duration_minutes,
      s.price,
      s.currency,
      pay.status as payment_status,
      pay.amount as payment_amount,
      pay.stripe_payment_intent_id
    FROM appointments a
    JOIN providers p ON a.provider_id = p.id
    JOIN users u ON a.client_id = u.id
    JOIN services s ON a.service_id = s.id
    LEFT JOIN payments pay ON pay.appointment_id = a.id
    WHERE a.id = ?
  `).bind(appointmentId).first();

  if (!appointment) {
    return c.json({
      error: 'Appointment not found'
    }, 404);
  }

  return c.json({
    success: true,
    data: appointment
  });
});

// Cancel a booking
app.delete('/:id', requireOwnership(), zValidator('json', CancelBookingRequestSchema), async (c) => {
  const user = c.get('user');
  const appointmentId = c.req.param('id');
  const { reason } = c.req.valid('json');

  const bookingService = new BookingService(c.env);
  const result = await bookingService.cancelBooking(user!.id, appointmentId, reason);

  return c.json({
    success: true,
    data: result
  });
});

// Reschedule a booking
app.put('/:id/reschedule', requireOwnership(), zValidator('json', RescheduleBookingRequestSchema), async (c) => {
  const user = c.get('user');
  const appointmentId = c.req.param('id');
  const { startTime, endTime, reason } = c.req.valid('json');

  const bookingService = new BookingService(c.env);
  const result = await bookingService.rescheduleAppointment(
    user!.id,
    appointmentId,
    startTime,
    endTime,
    reason
  );

  return c.json({
    success: true,
    data: result
  });
});

// Mark appointment as completed (provider only)
app.put('/:id/complete', requireOwnership(), async (c) => {
  const appointmentId = c.req.param('id');

  // Update appointment status
  const result = await c.env.DB.prepare(`
    UPDATE appointments
    SET status = 'COMPLETED',
        updated_at = datetime('now')
    WHERE id = ?
      AND end_time <= datetime('now')
      AND status = 'CONFIRMED'
  `).bind(appointmentId).run();

  if (result.meta.changes === 0) {
    return c.json({
      error: 'Cannot complete appointment',
      message: 'Appointment must be confirmed and past its end time'
    }, 400);
  }

  return c.json({
    success: true,
    message: 'Appointment marked as completed'
  });
});

// Mark appointment as no-show (provider only)
app.put('/:id/no-show', requireOwnership(), async (c) => {
  const appointmentId = c.req.param('id');

  // Update appointment status
  const result = await c.env.DB.prepare(`
    UPDATE appointments
    SET status = 'NO_SHOW',
        updated_at = datetime('now')
    WHERE id = ?
      AND start_time <= datetime('now')
      AND status IN ('SCHEDULED', 'CONFIRMED')
  `).bind(appointmentId).run();

  if (result.meta.changes === 0) {
    return c.json({
      error: 'Cannot mark appointment as no-show',
      message: 'Appointment must be past its start time'
    }, 400);
  }

  // Queue notification for no-show
  await c.env.NOTIFICATION_QUEUE.send({
    type: 'no_show',
    appointmentId
  });

  return c.json({
    success: true,
    message: 'Appointment marked as no-show'
  });
});

// Get upcoming appointments
app.get('/upcoming/:days', async (c) => {
  const user = c.get('user');
  const days = parseInt(c.req.param('days') || '7');

  const endDate = new Date();
  endDate.setDate(endDate.getDate() + days);

  const bookingService = new BookingService(c.env);
  const appointments = await bookingService.getUserAppointments(user!.id, user!.role, {
    startDate: new Date().toISOString(),
    endDate: endDate.toISOString(),
    status: 'CONFIRMED' as any
  });

  return c.json({
    success: true,
    data: appointments
  });
});

export const bookingRoutes = app;