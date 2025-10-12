/**
 * Appointments routes
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { Env, Variables } from '../types';
import { authMiddleware, requireProvider } from '../middleware/auth';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// All routes require authentication
app.use('*', authMiddleware());

// Get appointments for current user (provider)
app.get('/', async (c) => {
  const user = c.get('user');
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');
  const status = c.req.query('status');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  let query = `
    SELECT
      a.id,
      a.provider_id as providerId,
      a.service_id as serviceId,
      a.client_id as clientId,
      a.start_time as startTime,
      a.end_time as endTime,
      a.status,
      a.meeting_type as meetingType,
      a.meeting_url as meetingUrl,
      a.meeting_id as meetingId,
      a.meeting_password as meetingPassword,
      a.notes,
      a.cancellation_reason as cancellationReason,
      a.created_at as createdAt,
      a.updated_at as updatedAt,
      s.name as serviceName,
      s.price,
      s.currency,
      s.duration_minutes as serviceDuration,
      u.first_name as clientFirstName,
      u.last_name as clientLastName,
      u.email as clientEmail,
      u.phone as clientPhone
    FROM appointments a
    LEFT JOIN services s ON a.service_id = s.id
    LEFT JOIN users u ON a.client_id = u.id
    WHERE a.provider_id = ?
  `;

  const params: any[] = [provider.id];

  if (startDate) {
    query += ` AND DATE(a.start_time) >= ?`;
    params.push(startDate);
  }

  if (endDate) {
    query += ` AND DATE(a.start_time) <= ?`;
    params.push(endDate);
  }

  if (status) {
    query += ` AND LOWER(a.status) = ?`;
    params.push(status.toLowerCase());
  }

  query += ` ORDER BY a.start_time ASC`;

  const result = await c.env.DB.prepare(query).bind(...params).all();

  // Transform the results to match the frontend interface
  const appointments = (result.results || []).map((row: any) => ({
    id: row.id,
    providerId: row.providerId,
    serviceId: row.serviceId,
    clientId: row.clientId,
    startTime: row.startTime,
    endTime: row.endTime,
    status: row.status?.toLowerCase() || 'scheduled',
    meetingType: row.meetingType,
    meetingUrl: row.meetingUrl,
    meetingId: row.meetingId,
    meetingPassword: row.meetingPassword,
    notes: row.notes,
    cancellationReason: row.cancellationReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    service: {
      name: row.serviceName,
      price: row.price || 0,
      currency: row.currency || 'USD',
    },
    client: {
      firstName: row.clientFirstName || '',
      lastName: row.clientLastName || '',
      email: row.clientEmail || '',
      phone: row.clientPhone || '',
    },
  }));

  return c.json({
    success: true,
    data: appointments
  });
});

// Update appointment status
const UpdateAppointmentSchema = z.object({
  status: z.enum(['scheduled', 'confirmed', 'cancelled', 'completed', 'no_show']),
  cancellationReason: z.string().optional(),
});

app.put('/:appointmentId', zValidator('json', UpdateAppointmentSchema), async (c) => {
  const user = c.get('user');
  const appointmentId = c.req.param('appointmentId');
  const data = c.req.valid('json');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  // Verify appointment belongs to provider
  const appointment = await c.env.DB.prepare(`
    SELECT id FROM appointments WHERE id = ? AND provider_id = ?
  `).bind(appointmentId, provider.id).first();

  if (!appointment) {
    return c.json({ error: 'Appointment not found' }, 404);
  }

  const updates: string[] = ['status = ?'];
  const params: any[] = [data.status.toUpperCase()];

  if (data.status === 'cancelled' && data.cancellationReason) {
    updates.push('cancellation_reason = ?', 'cancelled_at = datetime("now")');
    params.push(data.cancellationReason);
  }

  updates.push('updated_at = datetime("now")');
  params.push(appointmentId);

  await c.env.DB.prepare(`
    UPDATE appointments SET ${updates.join(', ')} WHERE id = ?
  `).bind(...params).run();

  const updated = await c.env.DB.prepare(`
    SELECT * FROM appointments WHERE id = ?
  `).bind(appointmentId).first();

  return c.json({
    success: true,
    data: updated
  });
});

export const appointmentRoutes = app;
