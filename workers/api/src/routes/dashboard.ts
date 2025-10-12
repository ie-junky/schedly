/**
 * Dashboard routes - Provider dashboard statistics and appointments
 */

import { Hono } from 'hono';
import type { Env, Variables } from '../index';
import { authMiddleware } from '../middleware/auth';

const dashboard = new Hono<{ Bindings: Env; Variables: Variables }>();

// All routes require authentication
dashboard.use('*', authMiddleware());

/**
 * GET /api/dashboard/stats
 * Get dashboard statistics for the logged-in provider
 */
dashboard.get('/stats', async (c) => {
  const user = c.get('user');

  try {
    const today = new Date().toISOString().split('T')[0];
    const now = new Date().toISOString();

    // Get today's appointments count
    const todayAppointments = await c.env.DB.prepare(`
      SELECT COUNT(*) as count
      FROM appointments a
      JOIN providers p ON a.provider_id = p.id
      WHERE p.user_id = ?
        AND DATE(a.start_time) = ?
        AND a.status != 'CANCELLED'
    `).bind(user.id, today).first();

    // Get upcoming appointments count (future appointments)
    const upcomingAppointments = await c.env.DB.prepare(`
      SELECT COUNT(*) as count
      FROM appointments a
      JOIN providers p ON a.provider_id = p.id
      WHERE p.user_id = ?
        AND a.start_time > ?
        AND a.status != 'CANCELLED'
    `).bind(user.id, now).first();

    // Get total revenue (sum of all completed appointment prices)
    const revenue = await c.env.DB.prepare(`
      SELECT COALESCE(SUM(s.price), 0) as total
      FROM appointments a
      JOIN providers p ON a.provider_id = p.id
      JOIN services s ON a.service_id = s.id
      WHERE p.user_id = ?
        AND a.status = 'COMPLETED'
    `).bind(user.id).first();

    // Get pending bookings count (scheduled but not confirmed)
    const pendingBookings = await c.env.DB.prepare(`
      SELECT COUNT(*) as count
      FROM appointments a
      JOIN providers p ON a.provider_id = p.id
      WHERE p.user_id = ?
        AND a.status IN ('SCHEDULED', 'PENDING')
    `).bind(user.id).first();

    return c.json({
      todayAppointments: todayAppointments?.count || 0,
      upcomingAppointments: upcomingAppointments?.count || 0,
      totalRevenue: revenue?.total || 0,
      pendingBookings: pendingBookings?.count || 0,
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    return c.json({ error: 'Failed to fetch dashboard statistics' }, 500);
  }
});

/**
 * GET /api/dashboard/appointments
 * Get appointments for the logged-in provider
 */
dashboard.get('/appointments', async (c) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  try {
    const startDate = c.req.query('startDate');
    const endDate = c.req.query('endDate');
    const status = c.req.query('status');

    let query = `
      SELECT
        a.id,
        a.provider_id as providerId,
        a.service_id as serviceId,
        a.client_id as clientId,
        a.start_time as startTime,
        a.end_time as endTime,
        a.status,
        a.price,
        a.currency,
        a.payment_status as paymentStatus,
        a.client_name as clientName,
        a.client_email as clientEmail,
        a.client_phone as clientPhone,
        a.notes,
        a.cancellation_reason as cancellationReason,
        a.created_at as createdAt,
        a.updated_at as updatedAt,
        s.name as serviceName,
        s.duration_minutes as serviceDuration
      FROM appointments a
      JOIN providers p ON a.provider_id = p.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE p.user_id = ?
    `;

    const params: any[] = [user.id];

    if (startDate) {
      query += ` AND DATE(a.start_time) >= ?`;
      params.push(startDate);
    }

    if (endDate) {
      query += ` AND DATE(a.start_time) <= ?`;
      params.push(endDate);
    }

    if (status) {
      query += ` AND a.status = ?`;
      params.push(status.toUpperCase());
    }

    query += ` ORDER BY a.start_time ASC`;

    const result = await c.env.DB.prepare(query).bind(...params).all();

    // Transform the results to match the frontend interface
    const appointments = result.results.map((row: any) => ({
      id: row.id,
      providerId: row.providerId,
      serviceId: row.serviceId,
      clientId: row.clientId,
      startTime: row.startTime,
      endTime: row.endTime,
      status: row.status.toLowerCase(),
      price: row.price,
      currency: row.currency,
      paymentStatus: row.paymentStatus?.toLowerCase() || 'pending',
      clientName: row.clientName,
      clientEmail: row.clientEmail,
      clientPhone: row.clientPhone,
      notes: row.notes,
      cancellationReason: row.cancellationReason,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      service: row.serviceName ? {
        id: row.serviceId,
        name: row.serviceName,
        durationMinutes: row.serviceDuration,
      } : null,
    }));

    return c.json(appointments);
  } catch (error) {
    console.error('Dashboard appointments error:', error);
    return c.json({ error: 'Failed to fetch appointments' }, 500);
  }
});

export const dashboardRoutes = dashboard;
