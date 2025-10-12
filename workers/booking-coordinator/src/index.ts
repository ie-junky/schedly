/**
 * Booking Coordinator Durable Object
 *
 * Provides strong consistency guarantees for booking operations.
 * Each provider gets their own Durable Object instance to handle
 * concurrent booking attempts and prevent double-bookings.
 */

export interface Env {
  DB: D1Database;
}

interface Lock {
  appointmentId?: string;
  clientId: string;
  startTime: string;
  endTime: string;
  expiresAt: number;
  sessionId: string;
}

interface BookingRequest {
  providerId: string;
  clientId: string;
  serviceId: string;
  startTime: string;
  endTime: string;
  timezone: string;
  notes?: string;
  sessionId: string;
}

interface BookingValidation {
  isValid: boolean;
  reason?: string;
  conflicts?: any[];
}

export class BookingCoordinator implements DurableObject {
  private locks: Map<string, Lock> = new Map();
  private readonly LOCK_TTL_MS = 30000; // 30 seconds
  private readonly MAX_RETRIES = 3;
  private alarmInterval?: number;

  constructor(
    private readonly state: DurableObjectState,
    private readonly env: Env
  ) {
    // Initialize state from storage
    this.state.blockConcurrencyWhile(async () => {
      const stored = await this.state.storage.get<Map<string, Lock>>('locks');
      if (stored) {
        this.locks = new Map(stored);
        this.cleanupExpiredLocks();
      }
    });
  }

  /**
   * Main fetch handler for the Durable Object
   */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method;

    try {
      // Route based on path and method
      if (url.pathname === '/acquire-lock' && method === 'POST') {
        return await this.handleAcquireLock(request);
      }

      if (url.pathname === '/release-lock' && method === 'POST') {
        return await this.handleReleaseLock(request);
      }

      if (url.pathname === '/check-and-book' && method === 'POST') {
        return await this.handleCheckAndBook(request);
      }

      if (url.pathname === '/health' && method === 'GET') {
        return new Response(JSON.stringify({ status: 'healthy', locks: this.locks.size }), {
          headers: { 'Content-Type': 'application/json' }
        });
      }

      return new Response('Not Found', { status: 404 });
    } catch (error) {
      console.error('Durable Object error:', error);
      return new Response(
        JSON.stringify({
          error: 'Internal server error',
          message: error instanceof Error ? error.message : 'Unknown error'
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
  }

  /**
   * Acquire a lock for a specific time slot
   */
  private async handleAcquireLock(request: Request): Promise<Response> {
    const body = await request.json() as {
      startTime: string;
      endTime: string;
      clientId: string;
      sessionId: string;
    };

    // Clean up expired locks first
    this.cleanupExpiredLocks();

    // Create lock key based on time slot
    const lockKey = this.createLockKey(body.startTime, body.endTime);

    // Check if lock already exists
    const existingLock = this.locks.get(lockKey);
    if (existingLock && existingLock.sessionId !== body.sessionId) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: 'Time slot is locked by another session',
          lockedUntil: new Date(existingLock.expiresAt).toISOString()
        }),
        {
          status: 409,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Create or update lock
    const lock: Lock = {
      clientId: body.clientId,
      startTime: body.startTime,
      endTime: body.endTime,
      expiresAt: Date.now() + this.LOCK_TTL_MS,
      sessionId: body.sessionId
    };

    this.locks.set(lockKey, lock);
    await this.state.storage.put('locks', Array.from(this.locks.entries()));

    // Set alarm for cleanup if not already set
    if (!this.alarmInterval) {
      this.alarmInterval = Date.now() + this.LOCK_TTL_MS + 1000;
      await this.state.storage.setAlarm(this.alarmInterval);
    }

    return new Response(
      JSON.stringify({
        success: true,
        lockKey,
        expiresAt: new Date(lock.expiresAt).toISOString()
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }

  /**
   * Release a lock
   */
  private async handleReleaseLock(request: Request): Promise<Response> {
    const body = await request.json() as {
      lockKey?: string;
      startTime?: string;
      endTime?: string;
      sessionId: string;
    };

    const lockKey = body.lockKey || this.createLockKey(body.startTime!, body.endTime!);
    const lock = this.locks.get(lockKey);

    if (!lock) {
      return new Response(
        JSON.stringify({ success: true, message: 'Lock not found or already released' }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Only allow the session that created the lock to release it
    if (lock.sessionId !== body.sessionId) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: 'Cannot release lock owned by another session'
        }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    this.locks.delete(lockKey);
    await this.state.storage.put('locks', Array.from(this.locks.entries()));

    return new Response(
      JSON.stringify({ success: true }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }

  /**
   * Atomic check and book operation
   * This is the critical method that prevents double-bookings
   */
  private async handleCheckAndBook(request: Request): Promise<Response> {
    const bookingRequest = await request.json() as BookingRequest;

    // Clean up expired locks
    this.cleanupExpiredLocks();

    const lockKey = this.createLockKey(bookingRequest.startTime, bookingRequest.endTime);

    // Acquire lock for this operation
    const lock: Lock = {
      clientId: bookingRequest.clientId,
      startTime: bookingRequest.startTime,
      endTime: bookingRequest.endTime,
      expiresAt: Date.now() + this.LOCK_TTL_MS,
      sessionId: bookingRequest.sessionId
    };

    // Check if another session has the lock
    const existingLock = this.locks.get(lockKey);
    if (existingLock && existingLock.sessionId !== bookingRequest.sessionId) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: 'Time slot is being processed by another request',
          retryAfter: Math.ceil((existingLock.expiresAt - Date.now()) / 1000)
        }),
        {
          status: 409,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    // Set the lock
    this.locks.set(lockKey, lock);
    await this.state.storage.put('locks', Array.from(this.locks.entries()));

    try {
      // Perform database validation
      const validation = await this.validateBooking(bookingRequest);

      if (!validation.isValid) {
        // Release lock on validation failure
        this.locks.delete(lockKey);
        await this.state.storage.put('locks', Array.from(this.locks.entries()));

        return new Response(
          JSON.stringify({
            success: false,
            reason: validation.reason,
            conflicts: validation.conflicts
          }),
          {
            status: 409,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }

      // Create the appointment in the database
      const appointment = await this.createAppointment(bookingRequest);

      // Update lock with appointment ID
      lock.appointmentId = appointment.id;
      this.locks.set(lockKey, lock);
      await this.state.storage.put('locks', Array.from(this.locks.entries()));

      // Schedule lock cleanup after a delay
      setTimeout(async () => {
        this.locks.delete(lockKey);
        await this.state.storage.put('locks', Array.from(this.locks.entries()));
      }, 5000);

      return new Response(
        JSON.stringify({
          success: true,
          appointment
        }),
        {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        }
      );

    } catch (error) {
      // Release lock on error
      this.locks.delete(lockKey);
      await this.state.storage.put('locks', Array.from(this.locks.entries()));

      throw error;
    }
  }

  /**
   * Validate booking against database constraints
   */
  private async validateBooking(request: BookingRequest): Promise<BookingValidation> {
    try {
      // Check for conflicts with existing appointments
      const conflicts = await this.env.DB.prepare(`
        SELECT
          id,
          start_time,
          end_time,
          status
        FROM appointments
        WHERE provider_id = ?
          AND status NOT IN ('CANCELLED', 'NO_SHOW')
          AND (
            (start_time <= ? AND end_time > ?) OR
            (start_time < ? AND end_time >= ?) OR
            (start_time >= ? AND end_time <= ?)
          )
        LIMIT 5
      `)
      .bind(
        request.providerId,
        request.startTime, request.startTime,
        request.endTime, request.endTime,
        request.startTime, request.endTime
      )
      .all();

      if (conflicts.results && conflicts.results.length > 0) {
        return {
          isValid: false,
          reason: 'Time slot conflicts with existing appointment',
          conflicts: conflicts.results
        };
      }

      // Validate service and provider relationship
      const providerService = await this.env.DB.prepare(`
        SELECT
          ps.id,
          s.duration_minutes,
          s.min_advance_hours,
          s.max_advance_days,
          s.requires_payment,
          s.price,
          ps.custom_duration,
          ps.custom_price
        FROM provider_services ps
        JOIN services s ON ps.service_id = s.id
        WHERE ps.provider_id = ?
          AND ps.service_id = ?
          AND ps.is_active = 1
          AND s.is_active = 1
      `)
      .bind(request.providerId, request.serviceId)
      .first();

      if (!providerService) {
        return {
          isValid: false,
          reason: 'Provider does not offer this service'
        };
      }

      // Check advance booking constraints
      const now = new Date();
      const startTime = new Date(request.startTime);
      const hoursUntilStart = (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);

      if (hoursUntilStart < (providerService.min_advance_hours as number)) {
        return {
          isValid: false,
          reason: `Bookings must be made at least ${providerService.min_advance_hours} hours in advance`
        };
      }

      const daysUntilStart = hoursUntilStart / 24;
      if (daysUntilStart > (providerService.max_advance_days as number)) {
        return {
          isValid: false,
          reason: `Bookings cannot be made more than ${providerService.max_advance_days} days in advance`
        };
      }

      // Check availability rules
      const dayOfWeek = startTime.getUTCDay();
      const startTimeStr = startTime.toISOString().substring(11, 16); // HH:MM format
      const endTimeStr = new Date(request.endTime).toISOString().substring(11, 16);

      const availabilityRule = await this.env.DB.prepare(`
        SELECT id
        FROM availability_rules
        WHERE provider_id = ?
          AND day_of_week = ?
          AND start_time <= ?
          AND end_time >= ?
          AND is_active = 1
      `)
      .bind(request.providerId, dayOfWeek, startTimeStr, endTimeStr)
      .first();

      if (!availabilityRule) {
        return {
          isValid: false,
          reason: 'Provider is not available at this time'
        };
      }

      // Check for availability exceptions (holidays, time off)
      const exceptionDate = startTime.toISOString().substring(0, 10);
      const exception = await this.env.DB.prepare(`
        SELECT id
        FROM availability_exceptions
        WHERE provider_id = ?
          AND exception_date = ?
          AND (
            (start_time IS NULL AND end_time IS NULL) OR
            (start_time <= ? AND end_time >= ?)
          )
      `)
      .bind(request.providerId, exceptionDate, startTimeStr, endTimeStr)
      .first();

      if (exception) {
        return {
          isValid: false,
          reason: 'Provider is not available on this date'
        };
      }

      return { isValid: true };

    } catch (error) {
      console.error('Validation error:', error);
      return {
        isValid: false,
        reason: 'Failed to validate booking'
      };
    }
  }

  /**
   * Create appointment in the database
   */
  private async createAppointment(request: BookingRequest): Promise<any> {
    const appointmentId = crypto.randomUUID();

    const result = await this.env.DB.prepare(`
      INSERT INTO appointments (
        id,
        provider_id,
        client_id,
        service_id,
        status,
        start_time,
        end_time,
        timezone,
        notes,
        version,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, 'SCHEDULED', ?, ?, ?, ?, 1, datetime('now'), datetime('now'))
    `)
    .bind(
      appointmentId,
      request.providerId,
      request.clientId,
      request.serviceId,
      request.startTime,
      request.endTime,
      request.timezone,
      request.notes || null
    )
    .run();

    if (!result.success) {
      throw new Error('Failed to create appointment');
    }

    // Fetch and return the created appointment
    const appointment = await this.env.DB.prepare(`
      SELECT
        a.*,
        p.display_name as provider_name,
        s.name as service_name,
        s.price,
        s.duration_minutes,
        s.requires_payment
      FROM appointments a
      JOIN providers p ON a.provider_id = p.id
      JOIN services s ON a.service_id = s.id
      WHERE a.id = ?
    `)
    .bind(appointmentId)
    .first();

    return appointment;
  }

  /**
   * Handle alarm for periodic cleanup
   */
  async alarm(): Promise<void> {
    this.cleanupExpiredLocks();
    await this.state.storage.put('locks', Array.from(this.locks.entries()));

    // Reset alarm if there are still locks
    if (this.locks.size > 0) {
      this.alarmInterval = Date.now() + this.LOCK_TTL_MS + 1000;
      await this.state.storage.setAlarm(this.alarmInterval);
    } else {
      this.alarmInterval = undefined;
    }
  }

  /**
   * Clean up expired locks
   */
  private cleanupExpiredLocks(): void {
    const now = Date.now();
    const expiredKeys: string[] = [];

    for (const [key, lock] of this.locks.entries()) {
      if (lock.expiresAt < now) {
        expiredKeys.push(key);
      }
    }

    for (const key of expiredKeys) {
      this.locks.delete(key);
    }

    if (expiredKeys.length > 0) {
      console.log(`Cleaned up ${expiredKeys.length} expired locks`);
    }
  }

  /**
   * Create a consistent lock key from time slot
   */
  private createLockKey(startTime: string, endTime: string): string {
    return `${startTime}_${endTime}`;
  }
}

// Export the Durable Object namespace binding
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return new Response('This is the Booking Coordinator Durable Object worker', {
      status: 200
    });
  }
};