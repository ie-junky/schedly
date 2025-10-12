/**
 * Provider "me" routes - authenticated provider's own data
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { Env, Variables } from '../types';
import { authMiddleware, requireProvider } from '../middleware/auth';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// All routes require authentication
app.use('*', authMiddleware());
app.use('*', requireProvider(false)); // false = allow providers only

// Get current provider's profile
app.get('/', async (c) => {
  const user = c.get('user');

  const provider = await c.env.DB.prepare(`
    SELECT
      p.*,
      u.first_name,
      u.last_name,
      u.email,
      u.phone
    FROM providers p
    JOIN users u ON p.user_id = u.id
    WHERE u.id = ?
  `).bind(user.id).first();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  return c.json(provider);
});

// Update current provider's profile
const UpdateProfileSchema = z.object({
  displayName: z.string().optional(),
  bio: z.string().nullable().optional(),
  profileImageUrl: z.string().url().nullable().optional(),
  websiteUrl: z.string().url().nullable().optional(),
  businessAddress: z.string().nullable().optional(),
});

app.put('/', zValidator('json', UpdateProfileSchema), async (c) => {
  const user = c.get('user');
  const data = c.req.valid('json');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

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

  if (data.profileImageUrl !== undefined) {
    updates.push('profile_image_url = ?');
    params.push(data.profileImageUrl);
  }

  if (data.websiteUrl !== undefined) {
    updates.push('website_url = ?');
    params.push(data.websiteUrl);
  }

  if (data.businessAddress !== undefined) {
    updates.push('business_address = ?');
    params.push(data.businessAddress);
  }

  if (updates.length > 0) {
    updates.push('updated_at = datetime("now")');
    params.push(provider.id);

    await c.env.DB.prepare(`
      UPDATE providers SET ${updates.join(', ')} WHERE id = ?
    `).bind(...params).run();
  }

  const updated = await c.env.DB.prepare(`
    SELECT * FROM providers WHERE id = ?
  `).bind(provider.id).first();

  return c.json({
    success: true,
    data: updated
  });
});

// Get current provider's services
app.get('/services', async (c) => {
  const user = c.get('user');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  const services = await c.env.DB.prepare(`
    SELECT
      s.id,
      s.name,
      s.description,
      s.duration_minutes as duration,
      s.price,
      s.currency,
      s.requires_payment as requiresPayment,
      s.max_advance_days as maxAdvanceBookingDays,
      s.min_advance_hours as minNoticeHours,
      s.is_active as isActive
    FROM services s
    WHERE s.provider_id = ?
    ORDER BY s.name
  `).bind(provider.id).all();

  return c.json({
    success: true,
    data: services.results || []
  });
});

// Create a new service for current provider
const CreateServiceSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  duration: z.number().min(15),
  price: z.number().min(0),
  currency: z.string().default('USD'),
  requiresPayment: z.boolean().default(false),
  maxAdvanceBookingDays: z.number().nullable().optional(),
  minNoticeHours: z.number().nullable().optional(),
});

app.post('/services', zValidator('json', CreateServiceSchema), async (c) => {
  const user = c.get('user');
  const data = c.req.valid('json');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  const serviceId = crypto.randomUUID();
  await c.env.DB.prepare(`
    INSERT INTO services (
      id, provider_id, name, description, duration_minutes, price, currency,
      requires_payment, max_advance_days, min_advance_hours,
      is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))
  `).bind(
    serviceId,
    provider.id,
    data.name,
    data.description || null,
    data.duration,
    data.price,
    data.currency,
    data.requiresPayment ? 1 : 0,
    data.maxAdvanceBookingDays || null,
    data.minNoticeHours || null
  ).run();

  const service = await c.env.DB.prepare(`
    SELECT
      id,
      name,
      description,
      duration_minutes as duration,
      price,
      currency,
      requires_payment as requiresPayment,
      max_advance_days as maxAdvanceBookingDays,
      min_advance_hours as minNoticeHours,
      is_active as isActive
    FROM services WHERE id = ?
  `).bind(serviceId).first();

  return c.json({
    success: true,
    data: service
  }, 201);
});

// Update a service
const UpdateServiceSchema = z.object({
  name: z.string().optional(),
  description: z.string().nullable().optional(),
  duration: z.number().min(15).optional(),
  price: z.number().min(0).optional(),
  currency: z.string().optional(),
  requiresPayment: z.boolean().optional(),
  maxAdvanceBookingDays: z.number().nullable().optional(),
  minNoticeHours: z.number().nullable().optional(),
  isActive: z.boolean().optional(),
});

app.put('/services/:serviceId', zValidator('json', UpdateServiceSchema), async (c) => {
  const user = c.get('user');
  const serviceId = c.req.param('serviceId');
  const data = c.req.valid('json');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  // Verify service belongs to provider
  const service = await c.env.DB.prepare(`
    SELECT id FROM services WHERE id = ? AND provider_id = ?
  `).bind(serviceId, provider.id).first();

  if (!service) {
    return c.json({ error: 'Service not found' }, 404);
  }

  const updates: string[] = [];
  const params: any[] = [];

  if (data.name !== undefined) {
    updates.push('name = ?');
    params.push(data.name);
  }

  if (data.description !== undefined) {
    updates.push('description = ?');
    params.push(data.description);
  }

  if (data.duration !== undefined) {
    updates.push('duration_minutes = ?');
    params.push(data.duration);
  }

  if (data.price !== undefined) {
    updates.push('price = ?');
    params.push(data.price);
  }

  if (data.currency !== undefined) {
    updates.push('currency = ?');
    params.push(data.currency);
  }

  if (data.requiresPayment !== undefined) {
    updates.push('requires_payment = ?');
    params.push(data.requiresPayment ? 1 : 0);
  }

  if (data.maxAdvanceBookingDays !== undefined) {
    updates.push('max_advance_days = ?');
    params.push(data.maxAdvanceBookingDays);
  }

  if (data.minNoticeHours !== undefined) {
    updates.push('min_advance_hours = ?');
    params.push(data.minNoticeHours);
  }

  if (data.isActive !== undefined) {
    updates.push('is_active = ?');
    params.push(data.isActive ? 1 : 0);
  }

  if (updates.length > 0) {
    updates.push('updated_at = datetime("now")');
    params.push(serviceId);

    await c.env.DB.prepare(`
      UPDATE services SET ${updates.join(', ')} WHERE id = ?
    `).bind(...params).run();
  }

  const updated = await c.env.DB.prepare(`
    SELECT
      id,
      name,
      description,
      duration_minutes as duration,
      price,
      currency,
      requires_payment as requiresPayment,
      max_advance_days as maxAdvanceBookingDays,
      min_advance_hours as minNoticeHours,
      is_active as isActive
    FROM services WHERE id = ?
  `).bind(serviceId).first();

  return c.json({
    success: true,
    data: updated
  });
});

// Delete a service
app.delete('/services/:serviceId', async (c) => {
  const user = c.get('user');
  const serviceId = c.req.param('serviceId');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  // Verify service belongs to provider
  const service = await c.env.DB.prepare(`
    SELECT id FROM services WHERE id = ? AND provider_id = ?
  `).bind(serviceId, provider.id).first();

  if (!service) {
    return c.json({ error: 'Service not found' }, 404);
  }

  // Soft delete
  await c.env.DB.prepare(`
    UPDATE services SET is_active = 0, updated_at = datetime('now')
    WHERE id = ?
  `).bind(serviceId).run();

  return c.json({ success: true });
});

// Get current provider's availability
app.get('/availability', async (c) => {
  const user = c.get('user');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  const rules = await c.env.DB.prepare(`
    SELECT
      id,
      day_of_week as dayOfWeek,
      start_time as startTime,
      end_time as endTime,
      is_recurring as isRecurring
    FROM availability_rules
    WHERE provider_id = ?
    ORDER BY day_of_week, start_time
  `).bind(provider.id).all();

  return c.json({
    success: true,
    data: rules.results || []
  });
});

// Create availability rule
const CreateAvailabilitySchema = z.object({
  dayOfWeek: z.number().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  isRecurring: z.boolean().default(true),
});

app.post('/availability', zValidator('json', CreateAvailabilitySchema), async (c) => {
  const user = c.get('user');
  const data = c.req.valid('json');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  const ruleId = crypto.randomUUID();
  await c.env.DB.prepare(`
    INSERT INTO availability_rules (
      id, provider_id, day_of_week, start_time, end_time,
      is_recurring, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
  `).bind(
    ruleId,
    provider.id,
    data.dayOfWeek,
    data.startTime,
    data.endTime,
    data.isRecurring ? 1 : 0
  ).run();

  const rule = await c.env.DB.prepare(`
    SELECT
      id,
      day_of_week as dayOfWeek,
      start_time as startTime,
      end_time as endTime,
      is_recurring as isRecurring
    FROM availability_rules WHERE id = ?
  `).bind(ruleId).first();

  return c.json({
    success: true,
    data: rule
  }, 201);
});

// Delete availability rule
app.delete('/availability/:ruleId', async (c) => {
  const user = c.get('user');
  const ruleId = c.req.param('ruleId');

  // Get provider ID
  const provider = await c.env.DB.prepare(`
    SELECT id FROM providers WHERE user_id = ?
  `).bind(user.id).first<{ id: string }>();

  if (!provider) {
    return c.json({ error: 'Provider profile not found' }, 404);
  }

  // Verify rule belongs to provider
  const rule = await c.env.DB.prepare(`
    SELECT id FROM availability_rules WHERE id = ? AND provider_id = ?
  `).bind(ruleId, provider.id).first();

  if (!rule) {
    return c.json({ error: 'Availability rule not found' }, 404);
  }

  await c.env.DB.prepare(`
    DELETE FROM availability_rules WHERE id = ?
  `).bind(ruleId).run();

  return c.json({ success: true });
});

export const providerMeRoutes = app;
