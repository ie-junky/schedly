/**
 * Service routes
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { Env, Variables, CreateServiceRequestSchema, UpdateServiceRequestSchema, UserRole } from '../types';
import { authMiddleware, requireRole, optionalAuth } from '../middleware/auth';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Get all services (public)
app.get('/', optionalAuth(), async (c) => {
  const isActive = c.req.query('active') !== 'false';

  const services = await c.env.DB.prepare(`
    SELECT * FROM services
    WHERE is_active = ?
    ORDER BY name
  `).bind(isActive ? 1 : 0).all();

  return c.json({
    success: true,
    data: services.results || []
  });
});

// Get service by ID (public)
app.get('/:id', optionalAuth(), async (c) => {
  const serviceId = c.req.param('id');

  const service = await c.env.DB.prepare(`
    SELECT * FROM services WHERE id = ?
  `).bind(serviceId).first();

  if (!service) {
    return c.json({ error: 'Service not found' }, 404);
  }

  // Get providers offering this service
  const providers = await c.env.DB.prepare(`
    SELECT
      p.*,
      ps.custom_price,
      ps.custom_duration
    FROM provider_services ps
    JOIN providers p ON ps.provider_id = p.id
    WHERE ps.service_id = ? AND ps.is_active = 1 AND p.is_active = 1
  `).bind(serviceId).all();

  return c.json({
    success: true,
    data: {
      ...service,
      providers: providers.results || []
    }
  });
});

// Create service (admin only)
app.post('/', authMiddleware(), requireRole([UserRole.SUPER_ADMIN]), zValidator('json', CreateServiceRequestSchema), async (c) => {
  const data = c.req.valid('json');

  const serviceId = crypto.randomUUID();
  await c.env.DB.prepare(`
    INSERT INTO services (
      id, name, description, duration_minutes, price, currency,
      requires_payment, max_advance_days, min_advance_hours,
      cancellation_hours, buffer_before_minutes, buffer_after_minutes,
      is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))
  `).bind(
    serviceId,
    data.name,
    data.description || null,
    data.durationMinutes,
    data.price,
    data.currency,
    data.requiresPayment ? 1 : 0,
    data.maxAdvanceDays,
    data.minAdvanceHours,
    data.cancellationHours,
    data.bufferBeforeMinutes,
    data.bufferAfterMinutes
  ).run();

  const service = await c.env.DB.prepare(`
    SELECT * FROM services WHERE id = ?
  `).bind(serviceId).first();

  return c.json({
    success: true,
    data: service
  }, 201);
});

// Update service (admin only)
app.put('/:id', authMiddleware(), requireRole([UserRole.SUPER_ADMIN]), zValidator('json', UpdateServiceRequestSchema), async (c) => {
  const serviceId = c.req.param('id');
  const data = c.req.valid('json');

  const updates: string[] = [];
  const params: any[] = [];

  Object.entries(data).forEach(([key, value]) => {
    if (value !== undefined) {
      const column = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
      updates.push(`${column} = ?`);
      params.push(typeof value === 'boolean' ? (value ? 1 : 0) : value);
    }
  });

  if (updates.length > 0) {
    updates.push('updated_at = datetime("now")');
    params.push(serviceId);

    await c.env.DB.prepare(`
      UPDATE services SET ${updates.join(', ')} WHERE id = ?
    `).bind(...params).run();
  }

  const updated = await c.env.DB.prepare(`
    SELECT * FROM services WHERE id = ?
  `).bind(serviceId).first();

  return c.json({
    success: true,
    data: updated
  });
});

// Delete service (admin only)
app.delete('/:id', authMiddleware(), requireRole([UserRole.SUPER_ADMIN]), async (c) => {
  const serviceId = c.req.param('id');

  // Soft delete
  await c.env.DB.prepare(`
    UPDATE services SET is_active = 0, updated_at = datetime('now')
    WHERE id = ?
  `).bind(serviceId).run();

  return c.json({ success: true });
});

export const serviceRoutes = app;