/**
 * Provider routes
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { Env, Variables, UpdateProviderRequestSchema } from '../types';
import { authMiddleware, optionalAuth, requireProvider } from '../middleware/auth';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Get all providers (public)
app.get('/', optionalAuth(), async (c) => {
  const page = parseInt(c.req.query('page') || '1');
  const limit = parseInt(c.req.query('limit') || '20');
  const offset = (page - 1) * limit;
  const search = c.req.query('search');

  let query = `
    SELECT
      p.*,
      u.first_name,
      u.last_name,
      u.email
    FROM providers p
    JOIN users u ON p.user_id = u.id
    WHERE p.is_active = 1
  `;

  const params: any[] = [];

  if (search) {
    query += ` AND (p.display_name LIKE ? OR u.email LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`);
  }

  const countQuery = query.replace('SELECT p.*, u.first_name, u.last_name, u.email', 'SELECT COUNT(*) as total');
  const countResult = await c.env.DB.prepare(countQuery).bind(...params).first<{ total: number }>();

  query += ' ORDER BY p.created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const providers = await c.env.DB.prepare(query).bind(...params).all();

  return c.json({
    success: true,
    data: {
      items: providers.results || [],
      total: countResult?.total || 0,
      page,
      pageSize: limit,
      totalPages: Math.ceil((countResult?.total || 0) / limit)
    }
  });
});

// Get provider profile (public)
app.get('/:id', optionalAuth(), async (c) => {
  const providerId = c.req.param('id');

  const provider = await c.env.DB.prepare(`
    SELECT
      p.*,
      u.first_name,
      u.last_name,
      u.email,
      u.phone
    FROM providers p
    JOIN users u ON p.user_id = u.id
    WHERE p.id = ?
  `).bind(providerId).first();

  if (!provider) {
    return c.json({ error: 'Provider not found' }, 404);
  }

  // Get provider's services
  const services = await c.env.DB.prepare(`
    SELECT
      s.*,
      ps.custom_price,
      ps.custom_duration
    FROM provider_services ps
    JOIN services s ON ps.service_id = s.id
    WHERE ps.provider_id = ? AND ps.is_active = 1 AND s.is_active = 1
  `).bind(providerId).all();

  return c.json({
    success: true,
    data: {
      ...provider,
      services: services.results || []
    }
  });
});

// Update provider profile
app.put('/:id', authMiddleware(), requireProvider(true), zValidator('json', UpdateProviderRequestSchema), async (c) => {
  const providerId = c.req.param('id');
  const data = c.req.valid('json');

  const updates: string[] = [];
  const params: any[] = [];

  if (data.displayName !== undefined) {
    updates.push('display_name = ?');
    params.push(data.displayName);
  }

  if (data.bio !== undefined) {
    updates.push('bio = ?');
    params.push(data.bio);
  }

  if (data.avatarUrl !== undefined) {
    updates.push('avatar_url = ?');
    params.push(data.avatarUrl);
  }

  if (data.isActive !== undefined) {
    updates.push('is_active = ?');
    params.push(data.isActive ? 1 : 0);
  }

  if (data.settings !== undefined) {
    updates.push('settings = ?');
    params.push(JSON.stringify(data.settings));
  }

  if (updates.length > 0) {
    updates.push('updated_at = datetime("now")');
    params.push(providerId);

    await c.env.DB.prepare(`
      UPDATE providers SET ${updates.join(', ')} WHERE id = ?
    `).bind(...params).run();
  }

  const updated = await c.env.DB.prepare(`
    SELECT * FROM providers WHERE id = ?
  `).bind(providerId).first();

  return c.json({
    success: true,
    data: updated
  });
});

// Get provider's services
app.get('/:id/services', optionalAuth(), async (c) => {
  const providerId = c.req.param('id');

  const services = await c.env.DB.prepare(`
    SELECT
      id,
      name,
      description,
      duration_minutes as durationMinutes,
      price,
      currency,
      requires_payment as requiresPayment,
      max_advance_days as maxAdvanceDays,
      min_advance_hours as minAdvanceHours,
      is_active as isActive
    FROM services
    WHERE provider_id = ?
    ORDER BY name
  `).bind(providerId).all();

  return c.json({
    success: true,
    data: services.results || []
  });
});

// Add service to provider
app.post('/:id/services/:serviceId', authMiddleware(), requireProvider(true), async (c) => {
  const providerId = c.req.param('id');
  const serviceId = c.req.param('serviceId');
  const body = await c.req.json() as any;

  await c.env.DB.prepare(`
    INSERT INTO provider_services (
      id, provider_id, service_id, custom_price, custom_duration,
      is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, 1, datetime('now'))
    ON CONFLICT(provider_id, service_id) DO UPDATE SET
      custom_price = excluded.custom_price,
      custom_duration = excluded.custom_duration,
      is_active = 1
  `).bind(
    crypto.randomUUID(),
    providerId,
    serviceId,
    body.customPrice || null,
    body.customDuration || null
  ).run();

  return c.json({ success: true }, 201);
});

// Remove service from provider
app.delete('/:id/services/:serviceId', authMiddleware(), requireProvider(true), async (c) => {
  const providerId = c.req.param('id');
  const serviceId = c.req.param('serviceId');

  await c.env.DB.prepare(`
    UPDATE provider_services SET is_active = 0
    WHERE provider_id = ? AND service_id = ?
  `).bind(providerId, serviceId).run();

  return c.json({ success: true });
});

export const providerRoutes = app;