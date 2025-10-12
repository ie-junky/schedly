import { Injectable } from '@nestjs/common';
import {
  addMinutes,
  format,
  parse,
  isAfter,
  isBefore,
  isEqual,
  startOfDay,
  endOfDay,
  eachDayOfInterval,
  getDay,
  setHours,
  setMinutes,
  addDays,
  addHours,
} from 'date-fns';
import { zonedTimeToUtc, utcToZonedTime } from 'date-fns-tz';
import { AvailabilityRule, Appointment, Service } from '@prisma/client';

export interface TimeSlot {
  startTime: Date;
  endTime: Date;
  available: boolean;
}

export interface AvailabilityOptions {
  timezone: string;
  includeBufferTime?: boolean;
  checkMinAdvance?: boolean;
  checkMaxAdvance?: boolean;
}

@Injectable()
export class AvailabilityCalculator {
  /**
   * Calculate available time slots based on rules, existing appointments, and service duration
   */
  calculateSlots(
    rules: AvailabilityRule[],
    appointments: Appointment[],
    service: Service,
    startDate: Date,
    endDate: Date,
    options: AvailabilityOptions = { timezone: 'UTC' },
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];
    const slotDuration = service.durationMinutes;
    const bufferBefore = options.includeBufferTime ? service.bufferBeforeMinutes : 0;
    const bufferAfter = options.includeBufferTime ? service.bufferAfterMinutes : 0;
    const totalSlotDuration = slotDuration + bufferBefore + bufferAfter;

    // Get all days in the range
    const days = eachDayOfInterval({ start: startDate, end: endDate });

    for (const day of days) {
      // Check if this day is within booking advance limits
      if (options.checkMinAdvance && this.isTooSoon(day, service.minAdvanceHours)) {
        continue;
      }
      if (options.checkMaxAdvance && this.isTooFar(day, service.maxAdvanceDays)) {
        continue;
      }

      const dayOfWeek = getDay(day);
      const dayRules = rules.filter((rule) => rule.dayOfWeek === dayOfWeek && rule.isActive);

      for (const rule of dayRules) {
        const daySlots = this.generateDaySlots(
          day,
          rule.startTime,
          rule.endTime,
          totalSlotDuration,
          options.timezone,
        );

        // Filter out slots that conflict with existing appointments
        const availableSlots = daySlots.map((slot) => ({
          ...slot,
          available: !this.hasConflict(slot, appointments, bufferBefore, bufferAfter),
        }));

        slots.push(...availableSlots);
      }
    }

    return slots;
  }

  /**
   * Generate time slots for a specific day based on availability rules
   */
  private generateDaySlots(
    date: Date,
    startTimeStr: string,
    endTimeStr: string,
    slotDuration: number,
    timezone: string,
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];

    // Parse time strings (e.g., "09:00", "17:00")
    const [startHour, startMinute] = startTimeStr.split(':').map(Number);
    const [endHour, endMinute] = endTimeStr.split(':').map(Number);

    // Create start and end times for the day in the specified timezone
    let startTime = setMinutes(setHours(date, startHour), startMinute);
    const endTime = setMinutes(setHours(date, endHour), endMinute);

    // Convert to UTC for storage
    startTime = zonedTimeToUtc(startTime, timezone);
    const endTimeUtc = zonedTimeToUtc(endTime, timezone);

    // Generate slots
    let currentSlotStart = startTime;
    while (isBefore(currentSlotStart, endTimeUtc)) {
      const currentSlotEnd = addMinutes(currentSlotStart, slotDuration);

      // Only add the slot if it ends before or at the end time
      if (!isAfter(currentSlotEnd, endTimeUtc)) {
        slots.push({
          startTime: currentSlotStart,
          endTime: currentSlotEnd,
          available: true,
        });
      }

      currentSlotStart = currentSlotEnd;
    }

    return slots;
  }

  /**
   * Check if a time slot conflicts with existing appointments
   */
  private hasConflict(
    slot: TimeSlot,
    appointments: Appointment[],
    bufferBefore: number,
    bufferAfter: number,
  ): boolean {
    // Extend the slot to include buffer times for conflict checking
    const bufferedStart = addMinutes(slot.startTime, -bufferBefore);
    const bufferedEnd = addMinutes(slot.endTime, bufferAfter);

    return appointments.some((appointment) => {
      // Skip cancelled appointments
      if (appointment.status === 'CANCELLED' || appointment.status === 'NO_SHOW') {
        return false;
      }

      // Check for overlap
      return (
        (isAfter(appointment.startTime, bufferedStart) && isBefore(appointment.startTime, bufferedEnd)) ||
        (isAfter(appointment.endTime, bufferedStart) && isBefore(appointment.endTime, bufferedEnd)) ||
        (isBefore(appointment.startTime, bufferedStart) && isAfter(appointment.endTime, bufferedEnd)) ||
        isEqual(appointment.startTime, bufferedStart) ||
        isEqual(appointment.endTime, bufferedEnd)
      );
    });
  }

  /**
   * Check if a date is too soon to book
   */
  private isTooSoon(date: Date, minAdvanceHours: number): boolean {
    const minBookingTime = addHours(new Date(), minAdvanceHours);
    return isBefore(date, minBookingTime);
  }

  /**
   * Check if a date is too far in the future to book
   */
  private isTooFar(date: Date, maxAdvanceDays: number): boolean {
    const maxBookingTime = addDays(new Date(), maxAdvanceDays);
    return isAfter(date, maxBookingTime);
  }

  /**
   * Get the next available slot after a given time
   */
  getNextAvailableSlot(
    slots: TimeSlot[],
    afterTime: Date = new Date(),
  ): TimeSlot | null {
    const futureAvailableSlots = slots
      .filter((slot) => slot.available && isAfter(slot.startTime, afterTime))
      .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

    return futureAvailableSlots[0] || null;
  }

  /**
   * Group slots by date for easier display
   */
  groupSlotsByDate(slots: TimeSlot[], timezone: string): Map<string, TimeSlot[]> {
    const groupedSlots = new Map<string, TimeSlot[]>();

    for (const slot of slots) {
      const localDate = utcToZonedTime(slot.startTime, timezone);
      const dateKey = format(localDate, 'yyyy-MM-dd');

      if (!groupedSlots.has(dateKey)) {
        groupedSlots.set(dateKey, []);
      }

      groupedSlots.get(dateKey)!.push(slot);
    }

    return groupedSlots;
  }

  /**
   * Check if a specific time slot is still available
   */
  isSlotAvailable(
    startTime: Date,
    endTime: Date,
    appointments: Appointment[],
  ): boolean {
    return !appointments.some((appointment) => {
      if (appointment.status === 'CANCELLED' || appointment.status === 'NO_SHOW') {
        return false;
      }

      return (
        (isAfter(appointment.startTime, startTime) && isBefore(appointment.startTime, endTime)) ||
        (isAfter(appointment.endTime, startTime) && isBefore(appointment.endTime, endTime)) ||
        (isBefore(appointment.startTime, startTime) && isAfter(appointment.endTime, endTime)) ||
        isEqual(appointment.startTime, startTime)
      );
    });
  }
}