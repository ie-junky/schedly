/**
 * User routes
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { Env, Variables, UpdateUserRequestSchema } from '../types';
import { authMiddleware } from '../middleware/auth';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Apply auth middleware to all user routes
app.use('*', authMiddleware());

// Get current user profile
app.get('/me', async (c) => {
  const user = c.get('user');

  const profile = await c.env.DB.prepare(`
    SELECT id, email, first_name, last_name, phone,
           timezone, locale, role, email_verified, created_at
    FROM users WHERE id = ?
  `).bind(user!.id).first();

  if (!profile) {
    return c.json({ error: 'User not found' }, 404);
  }

  // If user is a provider, include provider info
  if (user!.role === 'provider') {
    const provider = await c.env.DB.prepare(`
      SELECT * FROM providers WHERE user_id = ?
    `).bind(user!.id).first();

    return c.json({
      success: true,
      data: {
        ...profile,
        provider
      }
    });
  }

  return c.json({
    success: true,
    data: profile
  });
});

// Update user profile
app.put('/me', zValidator('json', UpdateUserRequestSchema), async (c) => {
  const user = c.get('user');
  const data = c.req.valid('json');

  const updates: string[] = [];
  const params: any[] = [];

  if (data.firstName !== undefined) {
    updates.push('first_name = ?');
    params.push(data.firstName);
  }

  if (data.lastName !== undefined) {
    updates.push('last_name = ?');
    params.push(data.lastName);
  }

  if (data.phone !== undefined) {
    updates.push('phone = ?');
    params.push(data.phone);
  }

  if (data.timezone !== undefined) {
    updates.push('timezone = ?');
    params.push(data.timezone);
  }

  if (data.locale !== undefined) {
    updates.push('locale = ?');
    params.push(data.locale);
  }

  if (updates.length > 0) {
    updates.push('updated_at = datetime("now")');
    params.push(user!.id);

    await c.env.DB.prepare(`
      UPDATE users SET ${updates.join(', ')} WHERE id = ?
    `).bind(...params).run();
  }

  const updated = await c.env.DB.prepare(`
    SELECT id, email, first_name, last_name, phone,
           timezone, locale, role, email_verified, created_at
    FROM users WHERE id = ?
  `).bind(user!.id).first();

  return c.json({
    success: true,
    data: updated
  });
});

// Delete user account
app.delete('/me', async (c) => {
  const user = c.get('user');

  // Soft delete by anonymizing data
  await c.env.DB.prepare(`
    UPDATE users
    SET email = ?,
        first_name = 'Deleted',
        last_name = 'User',
        phone = NULL,
        password_hash = '',
        updated_at = datetime('now')
    WHERE id = ?
  `).bind(`deleted_${user!.id}@deleted.com`, user!.id).run();

  // Delete all sessions
  const sessions = await c.env.DB.prepare(`
    SELECT id FROM sessions WHERE user_id = ?
  `).bind(user!.id).all();

  for (const session of sessions.results || []) {
    await c.env.SESSIONS.delete(`session:${session.id}`);
  }

  await c.env.DB.prepare(`
    DELETE FROM sessions WHERE user_id = ?
  `).bind(user!.id).run();

  return c.json({
    success: true,
    message: 'Account deleted successfully'
  });
});

// Get user's statistics
app.get('/me/stats', async (c) => {
  const user = c.get('user');

  const stats: any = {};

  if (user!.role === 'provider') {
    // Provider statistics
    const provider = await c.env.DB.prepare(`
      SELECT id FROM providers WHERE user_id = ?
    `).bind(user!.id).first<any>();

    if (provider) {
      const [total, upcoming, completed, cancelled] = await Promise.all([
        c.env.DB.prepare(`
          SELECT COUNT(*) as count FROM appointments WHERE provider_id = ?
        `).bind(provider.id).first<any>(),

        c.env.DB.prepare(`
          SELECT COUNT(*) as count FROM appointments
          WHERE provider_id = ? AND status IN ('SCHEDULED', 'CONFIRMED')
            AND start_time > datetime('now')
        `).bind(provider.id).first<any>(),

        c.env.DB.prepare(`
          SELECT COUNT(*) as count FROM appointments
          WHERE provider_id = ? AND status = 'COMPLETED'
        `).bind(provider.id).first<any>(),

        c.env.DB.prepare(`
          SELECT COUNT(*) as count FROM appointments
          WHERE provider_id = ? AND status = 'CANCELLED'
        `).bind(provider.id).first<any>()
      ]);

      stats.totalAppointments = total.count;
      stats.upcomingAppointments = upcoming.count;
      stats.completedAppointments = completed.count;
      stats.cancelledAppointments = cancelled.count;
    }
  } else {
    // Client statistics
    const [total, upcoming, completed, cancelled] = await Promise.all([
      c.env.DB.prepare(`
        SELECT COUNT(*) as count FROM appointments WHERE client_id = ?
      `).bind(user!.id).first<any>(),

      c.env.DB.prepare(`
        SELECT COUNT(*) as count FROM appointments
        WHERE client_id = ? AND status IN ('SCHEDULED', 'CONFIRMED')
          AND start_time > datetime('now')
      `).bind(user!.id).first<any>(),

      c.env.DB.prepare(`
        SELECT COUNT(*) as count FROM appointments
        WHERE client_id = ? AND status = 'COMPLETED'
      `).bind(user!.id).first<any>(),

      c.env.DB.prepare(`
        SELECT COUNT(*) as count FROM appointments
        WHERE client_id = ? AND status = 'CANCELLED'
      `).bind(user!.id).first<any>()
    ]);

    stats.totalBookings = total.count;
    stats.upcomingBookings = upcoming.count;
    stats.completedBookings = completed.count;
    stats.cancelledBookings = cancelled.count;
  }

  return c.json({
    success: true,
    data: stats
  });
});

export const userRoutes = app;