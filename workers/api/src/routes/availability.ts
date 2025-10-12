/**
 * Availability routes
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import {
  Env,
  Variables,
  GetAvailabilityRequestSchema,
  UpdateAvailabilityRulesRequestSchema,
  CreateAvailabilityExceptionRequestSchema
} from '../types';
import { AvailabilityService } from '../services/availability.service';
import { authMiddleware, requireProvider, optionalAuth } from '../middleware/auth';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Get availability for a provider (public endpoint with optional auth)
app.get('/:providerId', optionalAuth(), async (c) => {
  const providerId = c.req.param('providerId');

  const serviceId = c.req.query('serviceId');
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');
  const timezone = c.req.query('timezone') || 'UTC';

  if (!serviceId || !startDate || !endDate) {
    return c.json({
      error: 'Missing required parameters',
      message: 'serviceId, startDate, and endDate are required'
    }, 400);
  }

  const availabilityService = new AvailabilityService(c.env);
  const result = await availabilityService.getAvailableSlots(
    providerId,
    serviceId,
    startDate,
    endDate,
    timezone
  );

  return c.json({
    success: true,
    data: result
  });
});

// Get next available slot
app.get('/:providerId/next', optionalAuth(), async (c) => {
  const providerId = c.req.param('providerId');
  const serviceId = c.req.query('serviceId');
  const afterTime = c.req.query('afterTime');

  if (!serviceId) {
    return c.json({
      error: 'Missing required parameter',
      message: 'serviceId is required'
    }, 400);
  }

  const availabilityService = new AvailabilityService(c.env);
  const slot = await availabilityService.getNextAvailableSlot(
    providerId,
    serviceId,
    afterTime
  );

  return c.json({
    success: true,
    data: slot
  });
});

// Get provider's availability rules (requires auth)
app.get('/:providerId/rules', authMiddleware(), requireProvider(true), async (c) => {
  const providerId = c.req.param('providerId');

  const rules = await c.env.DB.prepare(`
    SELECT * FROM availability_rules
    WHERE provider_id = ?
    ORDER BY day_of_week, start_time
  `).bind(providerId).all();

  return c.json({
    success: true,
    data: rules.results || []
  });
});

// Update availability rules (provider only)
app.put('/:providerId/rules',
  authMiddleware(),
  requireProvider(true),
  zValidator('json', UpdateAvailabilityRulesRequestSchema),
  async (c) => {
    const providerId = c.req.param('providerId');
    const { rules } = c.req.valid('json');

    const availabilityService = new AvailabilityService(c.env);
    const result = await availabilityService.updateAvailabilityRules(providerId, rules);

    return c.json({
      success: true,
      data: result
    });
  }
);

// Get availability exceptions (provider only)
app.get('/:providerId/exceptions', authMiddleware(), requireProvider(true), async (c) => {
  const providerId = c.req.param('providerId');
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');

  let query = `
    SELECT * FROM availability_exceptions
    WHERE provider_id = ?
  `;
  const params: any[] = [providerId];

  if (startDate) {
    query += ' AND exception_date >= ?';
    params.push(startDate);
  }

  if (endDate) {
    query += ' AND exception_date <= ?';
    params.push(endDate);
  }

  query += ' ORDER BY exception_date';

  const exceptions = await c.env.DB.prepare(query).bind(...params).all();

  return c.json({
    success: true,
    data: exceptions.results || []
  });
});

// Add availability exception (provider only)
app.post('/:providerId/exceptions',
  authMiddleware(),
  requireProvider(true),
  zValidator('json', CreateAvailabilityExceptionRequestSchema),
  async (c) => {
    const providerId = c.req.param('providerId');
    const data = c.req.valid('json');

    const availabilityService = new AvailabilityService(c.env);
    const result = await availabilityService.addAvailabilityException(
      providerId,
      data.exceptionDate,
      data.startTime,
      data.endTime,
      data.reason,
      data.isRecurring
    );

    return c.json({
      success: true,
      data: result
    }, 201);
  }
);

// Remove availability exception (provider only)
app.delete('/:providerId/exceptions/:exceptionId',
  authMiddleware(),
  requireProvider(true),
  async (c) => {
    const providerId = c.req.param('providerId');
    const exceptionId = c.req.param('exceptionId');

    const availabilityService = new AvailabilityService(c.env);
    const result = await availabilityService.removeAvailabilityException(providerId, exceptionId);

    return c.json({
      success: true,
      data: result
    });
  }
);

// Bulk check availability for multiple providers
app.post('/bulk-check', optionalAuth(), async (c) => {
  const body = await c.req.json() as {
    providerIds: string[];
    serviceId: string;
    date: string;
    timezone?: string;
  };

  const { providerIds, serviceId, date, timezone = 'UTC' } = body;

  if (!providerIds || !serviceId || !date) {
    return c.json({
      error: 'Missing required parameters'
    }, 400);
  }

  const startDate = new Date(date);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(date);
  endDate.setHours(23, 59, 59, 999);

  const availabilityService = new AvailabilityService(c.env);

  const results = await Promise.all(
    providerIds.map(async (providerId) => {
      try {
        const availability = await availabilityService.getAvailableSlots(
          providerId,
          serviceId,
          startDate.toISOString(),
          endDate.toISOString(),
          timezone
        );
        return {
          providerId,
          available: availability.slots.some(slot => slot.available),
          slotsCount: availability.slots.filter(slot => slot.available).length,
          nextAvailable: availability.slots.find(slot => slot.available)
        };
      } catch (error) {
        return {
          providerId,
          available: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        };
      }
    })
  );

  return c.json({
    success: true,
    data: results
  });
});

export const availabilityRoutes = app;