/**
 * Availability Service
 * Calculates available time slots for providers
 */

import { Env, TimeSlot, AvailabilityRule, AppointmentStatus } from '../types';
import { NotFoundError, ValidationError } from '../middleware/error';

export class AvailabilityService {
  constructor(private env: Env) {}

  /**
   * Get available slots for a provider and service
   */
  async getAvailableSlots(
    providerId: string,
    serviceId: string,
    startDate: string,
    endDate: string,
    timezone: string = 'UTC'
  ): Promise<{ slots: TimeSlot[]; timezone: string; provider: any; service: any }> {
    // Validate dates
    const start = new Date(startDate);
    const end = new Date(endDate);
    const now = new Date();

    if (start >= end) {
      throw new ValidationError('End date must be after start date');
    }

    if (start < now) {
      // Adjust start date to current time if in the past
      start.setTime(now.getTime());
    }

    // Limit date range to prevent excessive computation
    const maxDays = 30;
    const daysDiff = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
    if (daysDiff > maxDays) {
      throw new ValidationError(`Date range cannot exceed ${maxDays} days`);
    }

    // Get provider, service, and their relationship
    const [provider, service, providerService] = await Promise.all([
      this.env.DB.prepare(`
        SELECT * FROM providers WHERE id = ? AND is_active = 1
      `).bind(providerId).first(),

      this.env.DB.prepare(`
        SELECT * FROM services WHERE id = ? AND is_active = 1
      `).bind(serviceId).first(),

      this.env.DB.prepare(`
        SELECT * FROM provider_services
        WHERE provider_id = ? AND service_id = ? AND is_active = 1
      `).bind(providerId, serviceId).first()
    ]);

    if (!provider) {
      throw new NotFoundError('Provider');
    }

    if (!service) {
      throw new NotFoundError('Service');
    }

    if (!providerService) {
      throw new ValidationError('Provider does not offer this service');
    }

    // Get availability rules
    const rules = await this.env.DB.prepare(`
      SELECT * FROM availability_rules
      WHERE provider_id = ? AND is_active = 1
      ORDER BY day_of_week, start_time
    `).bind(providerId).all();

    if (!rules.results || rules.results.length === 0) {
      return {
        slots: [],
        timezone,
        provider,
        service
      };
    }

    // Get existing appointments in the date range
    const appointments = await this.env.DB.prepare(`
      SELECT * FROM appointments
      WHERE provider_id = ?
        AND status NOT IN ('CANCELLED', 'NO_SHOW')
        AND start_time >= ?
        AND end_time <= ?
      ORDER BY start_time
    `).bind(
      providerId,
      start.toISOString(),
      end.toISOString()
    ).all();

    // Get availability exceptions (holidays, time off)
    const exceptions = await this.env.DB.prepare(`
      SELECT * FROM availability_exceptions
      WHERE provider_id = ?
        AND exception_date >= ?
        AND exception_date <= ?
    `).bind(
      providerId,
      start.toISOString().substring(0, 10),
      end.toISOString().substring(0, 10)
    ).all();

    // Check cache for this availability query
    const cacheKey = `availability:${providerId}:${serviceId}:${startDate}:${endDate}:${timezone}`;
    const cached = await this.env.CACHE.get(cacheKey, 'json') as any;

    if (cached && cached.expiresAt > Date.now()) {
      return {
        slots: cached.slots,
        timezone,
        provider,
        service
      };
    }

    // Calculate available slots
    const slots = this.calculateSlots(
      rules.results as AvailabilityRule[],
      appointments.results || [],
      exceptions.results || [],
      service as any,
      providerService as any,
      start,
      end,
      timezone
    );

    // Cache the results for 5 minutes
    await this.env.CACHE.put(
      cacheKey,
      JSON.stringify({
        slots,
        expiresAt: Date.now() + 5 * 60 * 1000
      }),
      {
        expirationTtl: 300 // 5 minutes
      }
    );

    return {
      slots,
      timezone,
      provider,
      service
    };
  }

  /**
   * Calculate available time slots
   */
  private calculateSlots(
    rules: AvailabilityRule[],
    appointments: any[],
    exceptions: any[],
    service: any,
    providerService: any,
    startDate: Date,
    endDate: Date,
    timezone: string
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];
    const slotDuration = providerService.custom_duration || service.duration_minutes;
    const bufferBefore = service.buffer_before_minutes || 0;
    const bufferAfter = service.buffer_after_minutes || 0;
    const totalSlotDuration = slotDuration + bufferBefore + bufferAfter;

    // Convert rules to a map by day of week
    const rulesByDay = new Map<number, AvailabilityRule[]>();
    for (const rule of rules) {
      if (!rulesByDay.has(rule.day_of_week)) {
        rulesByDay.set(rule.day_of_week, []);
      }
      rulesByDay.get(rule.day_of_week)!.push(rule);
    }

    // Convert exceptions to a Set for faster lookup
    const exceptionDates = new Set(exceptions.map(e => e.exception_date));
    const exceptionsByDate = new Map(exceptions.map(e => [e.exception_date, e]));

    // Convert appointments to intervals for conflict checking
    const bookedIntervals = appointments.map(apt => ({
      start: new Date(apt.start_time),
      end: new Date(apt.end_time)
    }));

    // Iterate through each day in the range
    const current = new Date(startDate);
    while (current <= endDate) {
      const dateStr = current.toISOString().substring(0, 10);
      const dayOfWeek = current.getUTCDay();

      // Skip if this date has an exception (holiday, day off)
      const exception = exceptionsByDate.get(dateStr);
      if (exception && !exception.start_time && !exception.end_time) {
        // Entire day is blocked
        current.setDate(current.getDate() + 1);
        continue;
      }

      // Get rules for this day of week
      const dayRules = rulesByDay.get(dayOfWeek);
      if (!dayRules || dayRules.length === 0) {
        current.setDate(current.getDate() + 1);
        continue;
      }

      // Process each rule for the day
      for (const rule of dayRules) {
        const daySlots = this.generateDaySlots(
          current,
          rule,
          slotDuration,
          totalSlotDuration,
          bookedIntervals,
          exception,
          service,
          timezone
        );
        slots.push(...daySlots);
      }

      current.setDate(current.getDate() + 1);
    }

    return slots;
  }

  /**
   * Generate time slots for a specific day
   */
  private generateDaySlots(
    date: Date,
    rule: AvailabilityRule,
    slotDuration: number,
    totalSlotDuration: number,
    bookedIntervals: { start: Date; end: Date }[],
    exception: any,
    service: any,
    timezone: string
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];

    // Parse rule times
    const [startHour, startMinute] = rule.start_time.split(':').map(Number);
    const [endHour, endMinute] = rule.end_time.split(':').map(Number);

    // Create start and end times for the day
    const dayStart = new Date(date);
    dayStart.setUTCHours(startHour, startMinute, 0, 0);

    const dayEnd = new Date(date);
    dayEnd.setUTCHours(endHour, endMinute, 0, 0);

    // Adjust for exceptions (partial day blocks)
    if (exception && exception.start_time && exception.end_time) {
      const [exStartHour, exStartMin] = exception.start_time.split(':').map(Number);
      const [exEndHour, exEndMin] = exception.end_time.split(':').map(Number);

      const exStart = new Date(date);
      exStart.setUTCHours(exStartHour, exStartMin, 0, 0);

      const exEnd = new Date(date);
      exEnd.setUTCHours(exEndHour, exEndMin, 0, 0);

      // If exception covers the entire rule period, skip
      if (exStart <= dayStart && exEnd >= dayEnd) {
        return slots;
      }

      // Adjust times if exception partially overlaps
      if (exStart <= dayStart && exEnd > dayStart && exEnd < dayEnd) {
        dayStart.setTime(exEnd.getTime());
      } else if (exStart > dayStart && exStart < dayEnd && exEnd >= dayEnd) {
        dayEnd.setTime(exStart.getTime());
      }
    }

    // Check advance booking constraints
    const now = new Date();
    const minBookingTime = new Date(now.getTime() + service.min_advance_hours * 60 * 60 * 1000);
    const maxBookingTime = new Date(now.getTime() + service.max_advance_days * 24 * 60 * 60 * 1000);

    // Generate slots
    let slotStart = new Date(dayStart);
    while (slotStart.getTime() + slotDuration * 60 * 1000 <= dayEnd.getTime()) {
      const slotEnd = new Date(slotStart.getTime() + slotDuration * 60 * 1000);

      // Check if slot is within booking window
      if (slotStart >= minBookingTime && slotStart <= maxBookingTime) {
        // Check for conflicts with existing appointments
        const hasConflict = this.hasConflict(
          slotStart,
          slotEnd,
          bookedIntervals,
          service.buffer_before_minutes || 0,
          service.buffer_after_minutes || 0
        );

        slots.push({
          startTime: slotStart.toISOString(),
          endTime: slotEnd.toISOString(),
          available: !hasConflict
        });
      }

      // Move to next slot
      slotStart = new Date(slotStart.getTime() + totalSlotDuration * 60 * 1000);
    }

    return slots;
  }

  /**
   * Check if a time slot conflicts with existing appointments
   */
  private hasConflict(
    slotStart: Date,
    slotEnd: Date,
    bookedIntervals: { start: Date; end: Date }[],
    bufferBefore: number,
    bufferAfter: number
  ): boolean {
    // Extend slot to include buffer times
    const bufferedStart = new Date(slotStart.getTime() - bufferBefore * 60 * 1000);
    const bufferedEnd = new Date(slotEnd.getTime() + bufferAfter * 60 * 1000);

    for (const interval of bookedIntervals) {
      // Check for any overlap
      if (
        (interval.start >= bufferedStart && interval.start < bufferedEnd) ||
        (interval.end > bufferedStart && interval.end <= bufferedEnd) ||
        (interval.start <= bufferedStart && interval.end >= bufferedEnd)
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Get next available slot for a provider and service
   */
  async getNextAvailableSlot(
    providerId: string,
    serviceId: string,
    afterTime?: string
  ): Promise<TimeSlot | null> {
    const after = afterTime ? new Date(afterTime) : new Date();
    const endDate = new Date(after.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days ahead

    const { slots } = await this.getAvailableSlots(
      providerId,
      serviceId,
      after.toISOString(),
      endDate.toISOString()
    );

    // Find first available slot
    for (const slot of slots) {
      if (slot.available && new Date(slot.startTime) > after) {
        return slot;
      }
    }

    return null;
  }

  /**
   * Update provider availability rules
   */
  async updateAvailabilityRules(providerId: string, rules: any[]) {
    // Validate provider exists
    const provider = await this.env.DB.prepare(`
      SELECT id FROM providers WHERE id = ?
    `).bind(providerId).first();

    if (!provider) {
      throw new NotFoundError('Provider');
    }

    // Start transaction-like operation
    try {
      // Delete existing rules
      await this.env.DB.prepare(`
        DELETE FROM availability_rules WHERE provider_id = ?
      `).bind(providerId).run();

      // Insert new rules
      for (const rule of rules) {
        await this.env.DB.prepare(`
          INSERT INTO availability_rules (
            id, provider_id, day_of_week, start_time, end_time,
            is_active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
        `).bind(
          crypto.randomUUID(),
          providerId,
          rule.dayOfWeek,
          rule.startTime,
          rule.endTime,
          rule.isActive !== false ? 1 : 0
        ).run();
      }

      // Invalidate cache for this provider
      const cachePattern = `availability:${providerId}:*`;
      // Note: KV doesn't support pattern deletion, so we'd need to track keys
      // For now, cache will expire naturally after 5 minutes

      return { success: true };
    } catch (error) {
      console.error('Failed to update availability rules:', error);
      throw new Error('Failed to update availability rules');
    }
  }

  /**
   * Add availability exception (holiday, time off, etc.)
   */
  async addAvailabilityException(
    providerId: string,
    exceptionDate: string,
    startTime?: string,
    endTime?: string,
    reason?: string,
    isRecurring: boolean = false
  ) {
    // Validate provider exists
    const provider = await this.env.DB.prepare(`
      SELECT id FROM providers WHERE id = ?
    `).bind(providerId).first();

    if (!provider) {
      throw new NotFoundError('Provider');
    }

    // Validate date is in the future
    const exception = new Date(exceptionDate);
    if (exception < new Date()) {
      throw new ValidationError('Cannot add exceptions for past dates');
    }

    // Check for existing exceptions on this date
    const existing = await this.env.DB.prepare(`
      SELECT id FROM availability_exceptions
      WHERE provider_id = ? AND exception_date = ?
    `).bind(providerId, exceptionDate).first();

    if (existing) {
      // Update existing exception
      await this.env.DB.prepare(`
        UPDATE availability_exceptions
        SET start_time = ?, end_time = ?, reason = ?, is_recurring = ?
        WHERE id = ?
      `).bind(
        startTime || null,
        endTime || null,
        reason || null,
        isRecurring ? 1 : 0,
        existing.id
      ).run();
    } else {
      // Create new exception
      await this.env.DB.prepare(`
        INSERT INTO availability_exceptions (
          id, provider_id, exception_date, start_time, end_time,
          reason, is_recurring, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
      `).bind(
        crypto.randomUUID(),
        providerId,
        exceptionDate,
        startTime || null,
        endTime || null,
        reason || null,
        isRecurring ? 1 : 0
      ).run();
    }

    // Invalidate cache for this provider
    // Cache will expire naturally after 5 minutes

    return { success: true };
  }

  /**
   * Remove availability exception
   */
  async removeAvailabilityException(providerId: string, exceptionId: string) {
    const result = await this.env.DB.prepare(`
      DELETE FROM availability_exceptions
      WHERE id = ? AND provider_id = ?
    `).bind(exceptionId, providerId).run();

    if (result.meta.changes === 0) {
      throw new NotFoundError('Exception');
    }

    return { success: true };
  }
}