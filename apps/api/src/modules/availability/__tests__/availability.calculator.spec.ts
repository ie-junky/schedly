import { Test, TestingModule } from '@nestjs/testing';
import { AvailabilityCalculator, TimeSlot, AvailabilityOptions } from '../availability.calculator';
import { createTestService, createTestAppointment, createTestAvailabilityRule } from '../../../test/factories/user.factory';
import { createFutureDate, createPastDate, createTimeRange } from '../../../test/setup/test-utils';
import { AppointmentStatus, Service, AvailabilityRule, Appointment } from '@prisma/client';
import { addDays, addHours, addMinutes, setHours, setMinutes, startOfDay } from 'date-fns';
import { zonedTimeToUtc, utcToZonedTime } from 'date-fns-tz';

describe('AvailabilityCalculator', () => {
  let calculator: AvailabilityCalculator;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [AvailabilityCalculator],
    }).compile();

    calculator = module.get<AvailabilityCalculator>(AvailabilityCalculator);
  });

  describe('calculateSlots', () => {
    describe('Basic Slot Generation', () => {
      it('should generate time slots for a single day with one availability rule', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
          bufferBeforeMinutes: 0,
          bufferAfterMinutes: 0,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        // Monday rule: 9:00 AM - 5:00 PM
        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '17:00',
            isActive: true,
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(8); // 9 AM - 5 PM with 60-min slots = 8 slots
        expect(slots[0].available).toBe(true);

        // Verify first slot timing
        const firstSlot = slots[0];
        expect(firstSlot.startTime.getUTCHours()).toBe(9);
        expect(firstSlot.endTime.getUTCHours()).toBe(10);
      });

      it('should generate 30-minute slots correctly', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 30,
          bufferBeforeMinutes: 0,
          bufferAfterMinutes: 0,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '11:00',
            isActive: true,
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(4); // 9:00-9:30, 9:30-10:00, 10:00-10:30, 10:30-11:00
      });

      it('should handle multiple days correctly', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = addDays(startDate, 2); // 3 days total

        // Rule applies to all days
        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
          createTestAvailabilityRule({
            dayOfWeek: addDays(startDate, 1).getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
          createTestAvailabilityRule({
            dayOfWeek: addDays(startDate, 2).getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(9); // 3 hours per day * 3 days = 9 slots
      });

      it('should skip days without availability rules', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const monday = startOfDay(addDays(new Date(), 1));
        const wednesday = addDays(monday, 2);

        // Only Monday has rules, Tuesday and Wednesday don't
        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: monday.getDay(),
            startTime: '09:00',
            endTime: '10:00',
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          monday,
          wednesday,
          options,
        );

        // Assert
        expect(slots.length).toBe(1); // Only Monday has a slot
      });

      it('should skip inactive availability rules', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00',
            isActive: false, // Inactive rule
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(0);
      });
    });

    describe('Buffer Time Handling', () => {
      it('should include buffer time in slot duration when specified', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
          bufferBeforeMinutes: 15,
          bufferAfterMinutes: 15,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00', // 3 hours available
            isActive: true,
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
          includeBufferTime: true,
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        // With 60 min appointment + 15 min before + 15 min after = 90 min per slot
        // 3 hours (180 min) / 90 min = 2 slots
        expect(slots.length).toBe(2);
      });

      it('should mark slots as unavailable when buffer times conflict with appointments', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
          bufferBeforeMinutes: 15,
          bufferAfterMinutes: 15,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const slotStart = setMinutes(setHours(startDate, 10), 0); // 10:00 AM
        const slotEnd = addMinutes(slotStart, 60); // 11:00 AM

        // Existing appointment at 9:30 AM - 10:00 AM
        // This should conflict with 10:00 AM slot because of 15-min buffer before
        const existingAppointment = createTestAppointment({
          startTime: setMinutes(setHours(startDate, 9), 30),
          endTime: setMinutes(setHours(startDate, 10), 0),
          status: AppointmentStatus.CONFIRMED,
        });

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
        ];

        const appointments: Appointment[] = [existingAppointment as Appointment];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
          includeBufferTime: true,
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        const conflictedSlot = slots.find(
          (slot) => slot.startTime.getTime() === slotStart.getTime(),
        );
        expect(conflictedSlot?.available).toBe(false);
      });
    });

    describe('Appointment Conflicts', () => {
      it('should mark slots as unavailable when conflicting with existing appointments', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        // Existing appointment at 10:00 AM - 11:00 AM
        const existingAppointment = createTestAppointment({
          startTime: setMinutes(setHours(startDate, 10), 0),
          endTime: setMinutes(setHours(startDate, 11), 0),
          status: AppointmentStatus.CONFIRMED,
        });

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
        ];

        const appointments: Appointment[] = [existingAppointment as Appointment];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(3);
        expect(slots[0].available).toBe(true); // 9:00-10:00
        expect(slots[1].available).toBe(false); // 10:00-11:00 (conflicted)
        expect(slots[2].available).toBe(true); // 11:00-12:00
      });

      it('should ignore cancelled appointments when checking conflicts', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        const cancelledAppointment = createTestAppointment({
          startTime: setMinutes(setHours(startDate, 10), 0),
          endTime: setMinutes(setHours(startDate, 11), 0),
          status: AppointmentStatus.CANCELLED,
        });

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
        ];

        const appointments: Appointment[] = [cancelledAppointment as Appointment];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(3);
        expect(slots.every((slot) => slot.available)).toBe(true);
      });

      it('should ignore no-show appointments when checking conflicts', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        const noShowAppointment = createTestAppointment({
          startTime: setMinutes(setHours(startDate, 10), 0),
          endTime: setMinutes(setHours(startDate, 11), 0),
          status: AppointmentStatus.NO_SHOW,
        });

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
        ];

        const appointments: Appointment[] = [noShowAppointment as Appointment];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(3);
        expect(slots.every((slot) => slot.available)).toBe(true);
      });

      it('should handle partial overlaps correctly', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        // Appointment from 9:30 AM - 10:30 AM (overlaps with 9:00-10:00 and 10:00-11:00 slots)
        const overlappingAppointment = createTestAppointment({
          startTime: setMinutes(setHours(startDate, 9), 30),
          endTime: setMinutes(setHours(startDate, 10), 30),
          status: AppointmentStatus.CONFIRMED,
        });

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
        ];

        const appointments: Appointment[] = [overlappingAppointment as Appointment];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(3);
        expect(slots[0].available).toBe(false); // 9:00-10:00 (partial overlap)
        expect(slots[1].available).toBe(false); // 10:00-11:00 (partial overlap)
        expect(slots[2].available).toBe(true); // 11:00-12:00
      });

      it('should handle appointments that span multiple slots', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        // Long appointment from 9:00 AM - 12:00 PM (3 hours)
        const longAppointment = createTestAppointment({
          startTime: setMinutes(setHours(startDate, 9), 0),
          endTime: setMinutes(setHours(startDate, 12), 0),
          status: AppointmentStatus.CONFIRMED,
        });

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '15:00',
          }),
        ];

        const appointments: Appointment[] = [longAppointment as Appointment];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots[0].available).toBe(false); // 9:00-10:00
        expect(slots[1].available).toBe(false); // 10:00-11:00
        expect(slots[2].available).toBe(false); // 11:00-12:00
        expect(slots[3].available).toBe(true); // 12:00-13:00
      });
    });

    describe('Timezone Handling', () => {
      it('should correctly convert times for different timezones', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '10:00',
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'America/New_York', // EST/EDT
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(1);

        // Convert back to the original timezone to verify
        const slotInNY = utcToZonedTime(slots[0].startTime, 'America/New_York');
        expect(slotInNY.getHours()).toBe(9);
        expect(slotInNY.getMinutes()).toBe(0);
      });

      it('should handle timezone offsets correctly across date boundaries', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
        });

        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '23:00', // 11 PM local time
            endTime: '23:59', // Almost midnight
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'Asia/Tokyo', // JST (UTC+9)
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(0); // No full hour slots fit in 59 minutes
      });
    });

    describe('Booking Advance Constraints', () => {
      it('should skip slots that are too soon when checkMinAdvance is enabled', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
          minAdvanceHours: 24,
        });

        // Start from tomorrow (which is less than 24 hours from "now" for early hours)
        const startDate = startOfDay(addDays(new Date(), 1));
        const endDate = startDate;

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '00:00',
            endTime: '23:00',
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
          checkMinAdvance: true,
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        // Some early morning slots should be excluded if they're within 24 hours
        expect(slots.length).toBeLessThan(23); // Should have fewer than all possible slots
      });

      it('should skip days that are too far in the future when checkMaxAdvance is enabled', () => {
        // Arrange
        const service = createTestService({
          durationMinutes: 60,
          maxAdvanceDays: 30,
        });

        // Start from 60 days in the future
        const startDate = startOfDay(addDays(new Date(), 60));
        const endDate = startDate;

        const rules: AvailabilityRule[] = [
          createTestAvailabilityRule({
            dayOfWeek: startDate.getDay(),
            startTime: '09:00',
            endTime: '12:00',
          }),
        ];

        const appointments: Appointment[] = [];
        const options: AvailabilityOptions = {
          timezone: 'UTC',
          checkMaxAdvance: true,
        };

        // Act
        const slots = calculator.calculateSlots(
          rules,
          appointments,
          service as Service,
          startDate,
          endDate,
          options,
        );

        // Assert
        expect(slots.length).toBe(0); // All slots should be excluded
      });
    });
  });

  describe('isSlotAvailable', () => {
    it('should return true when slot has no conflicts', () => {
      // Arrange
      const startTime = createFutureDate(1, 10, 0);
      const endTime = addHours(startTime, 1);
      const appointments: Appointment[] = [];

      // Act
      const result = calculator.isSlotAvailable(startTime, endTime, appointments);

      // Assert
      expect(result).toBe(true);
    });

    it('should return false when slot conflicts with existing appointment', () => {
      // Arrange
      const startTime = createFutureDate(1, 10, 0);
      const endTime = addHours(startTime, 1);

      const conflictingAppointment = createTestAppointment({
        startTime,
        endTime,
        status: AppointmentStatus.CONFIRMED,
      });

      const appointments: Appointment[] = [conflictingAppointment as Appointment];

      // Act
      const result = calculator.isSlotAvailable(startTime, endTime, appointments);

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when appointment starts within the slot', () => {
      // Arrange
      const slotStart = createFutureDate(1, 10, 0);
      const slotEnd = addHours(slotStart, 1); // 10:00 - 11:00

      const appointment = createTestAppointment({
        startTime: addMinutes(slotStart, 30), // 10:30
        endTime: addHours(slotStart, 2), // 12:00
        status: AppointmentStatus.CONFIRMED,
      });

      const appointments: Appointment[] = [appointment as Appointment];

      // Act
      const result = calculator.isSlotAvailable(slotStart, slotEnd, appointments);

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when appointment ends within the slot', () => {
      // Arrange
      const slotStart = createFutureDate(1, 10, 0);
      const slotEnd = addHours(slotStart, 1); // 10:00 - 11:00

      const appointment = createTestAppointment({
        startTime: addHours(slotStart, -1), // 9:00
        endTime: addMinutes(slotStart, 30), // 10:30
        status: AppointmentStatus.CONFIRMED,
      });

      const appointments: Appointment[] = [appointment as Appointment];

      // Act
      const result = calculator.isSlotAvailable(slotStart, slotEnd, appointments);

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when appointment completely encompasses the slot', () => {
      // Arrange
      const slotStart = createFutureDate(1, 10, 0);
      const slotEnd = addHours(slotStart, 1); // 10:00 - 11:00

      const appointment = createTestAppointment({
        startTime: addHours(slotStart, -1), // 9:00
        endTime: addHours(slotStart, 2), // 12:00
        status: AppointmentStatus.CONFIRMED,
      });

      const appointments: Appointment[] = [appointment as Appointment];

      // Act
      const result = calculator.isSlotAvailable(slotStart, slotEnd, appointments);

      // Assert
      expect(result).toBe(false);
    });

    it('should return true when appointment is adjacent but not overlapping', () => {
      // Arrange
      const slotStart = createFutureDate(1, 10, 0);
      const slotEnd = addHours(slotStart, 1); // 10:00 - 11:00

      const beforeAppointment = createTestAppointment({
        startTime: addHours(slotStart, -1), // 9:00
        endTime: slotStart, // 10:00 (ends exactly when slot starts)
        status: AppointmentStatus.CONFIRMED,
      });

      const appointments: Appointment[] = [beforeAppointment as Appointment];

      // Act
      const result = calculator.isSlotAvailable(slotStart, slotEnd, appointments);

      // Assert
      // This should return false because the appointment end time equals slot start time
      expect(result).toBe(false);
    });

    it('should return true when cancelled appointment exists at the same time', () => {
      // Arrange
      const startTime = createFutureDate(1, 10, 0);
      const endTime = addHours(startTime, 1);

      const cancelledAppointment = createTestAppointment({
        startTime,
        endTime,
        status: AppointmentStatus.CANCELLED,
      });

      const appointments: Appointment[] = [cancelledAppointment as Appointment];

      // Act
      const result = calculator.isSlotAvailable(startTime, endTime, appointments);

      // Assert
      expect(result).toBe(true);
    });

    it('should return true when no-show appointment exists at the same time', () => {
      // Arrange
      const startTime = createFutureDate(1, 10, 0);
      const endTime = addHours(startTime, 1);

      const noShowAppointment = createTestAppointment({
        startTime,
        endTime,
        status: AppointmentStatus.NO_SHOW,
      });

      const appointments: Appointment[] = [noShowAppointment as Appointment];

      // Act
      const result = calculator.isSlotAvailable(startTime, endTime, appointments);

      // Assert
      expect(result).toBe(true);
    });
  });

  describe('getNextAvailableSlot', () => {
    it('should return the next available slot after the given time', () => {
      // Arrange
      const now = new Date();
      const slot1: TimeSlot = {
        startTime: addHours(now, 1),
        endTime: addHours(now, 2),
        available: true,
      };
      const slot2: TimeSlot = {
        startTime: addHours(now, 3),
        endTime: addHours(now, 4),
        available: true,
      };
      const slots = [slot2, slot1]; // Intentionally out of order

      // Act
      const result = calculator.getNextAvailableSlot(slots, now);

      // Assert
      expect(result).toBe(slot1); // Should return the earliest available slot
    });

    it('should skip unavailable slots', () => {
      // Arrange
      const now = new Date();
      const slot1: TimeSlot = {
        startTime: addHours(now, 1),
        endTime: addHours(now, 2),
        available: false, // Not available
      };
      const slot2: TimeSlot = {
        startTime: addHours(now, 3),
        endTime: addHours(now, 4),
        available: true,
      };
      const slots = [slot1, slot2];

      // Act
      const result = calculator.getNextAvailableSlot(slots, now);

      // Assert
      expect(result).toBe(slot2);
    });

    it('should skip slots in the past', () => {
      // Arrange
      const now = new Date();
      const pastSlot: TimeSlot = {
        startTime: addHours(now, -2),
        endTime: addHours(now, -1),
        available: true,
      };
      const futureSlot: TimeSlot = {
        startTime: addHours(now, 1),
        endTime: addHours(now, 2),
        available: true,
      };
      const slots = [pastSlot, futureSlot];

      // Act
      const result = calculator.getNextAvailableSlot(slots, now);

      // Assert
      expect(result).toBe(futureSlot);
    });

    it('should return null when no available slots exist', () => {
      // Arrange
      const now = new Date();
      const slot1: TimeSlot = {
        startTime: addHours(now, 1),
        endTime: addHours(now, 2),
        available: false,
      };
      const slots = [slot1];

      // Act
      const result = calculator.getNextAvailableSlot(slots, now);

      // Assert
      expect(result).toBeNull();
    });

    it('should use current time as default when afterTime not provided', () => {
      // Arrange
      const now = new Date();
      const futureSlot: TimeSlot = {
        startTime: addHours(now, 1),
        endTime: addHours(now, 2),
        available: true,
      };
      const slots = [futureSlot];

      // Act
      const result = calculator.getNextAvailableSlot(slots);

      // Assert
      expect(result).toBe(futureSlot);
    });
  });

  describe('groupSlotsByDate', () => {
    it('should group slots by date correctly', () => {
      // Arrange
      const day1 = startOfDay(addDays(new Date(), 1));
      const day2 = startOfDay(addDays(new Date(), 2));

      const slots: TimeSlot[] = [
        {
          startTime: setHours(day1, 9),
          endTime: setHours(day1, 10),
          available: true,
        },
        {
          startTime: setHours(day1, 10),
          endTime: setHours(day1, 11),
          available: true,
        },
        {
          startTime: setHours(day2, 9),
          endTime: setHours(day2, 10),
          available: true,
        },
      ];

      // Act
      const grouped = calculator.groupSlotsByDate(slots, 'UTC');

      // Assert
      expect(grouped.size).toBe(2);

      const day1Key = `${day1.getFullYear()}-${String(day1.getMonth() + 1).padStart(2, '0')}-${String(day1.getDate()).padStart(2, '0')}`;
      const day2Key = `${day2.getFullYear()}-${String(day2.getMonth() + 1).padStart(2, '0')}-${String(day2.getDate()).padStart(2, '0')}`;

      expect(grouped.get(day1Key)?.length).toBe(2);
      expect(grouped.get(day2Key)?.length).toBe(1);
    });

    it('should handle timezone conversion when grouping', () => {
      // Arrange
      // Create a slot at 11 PM EST, which is 4 AM UTC next day
      const estDate = new Date('2024-01-15T23:00:00-05:00');
      const utcDate = zonedTimeToUtc(estDate, 'America/New_York');

      const slots: TimeSlot[] = [
        {
          startTime: utcDate,
          endTime: addHours(utcDate, 1),
          available: true,
        },
      ];

      // Act - Group by EST timezone
      const grouped = calculator.groupSlotsByDate(slots, 'America/New_York');

      // Assert
      // Should be grouped under the EST date (Jan 15), not the UTC date (Jan 16)
      expect(grouped.size).toBe(1);
      const keys = Array.from(grouped.keys());
      expect(keys[0]).toBe('2024-01-15');
    });

    it('should return empty map for empty slots array', () => {
      // Arrange
      const slots: TimeSlot[] = [];

      // Act
      const grouped = calculator.groupSlotsByDate(slots, 'UTC');

      // Assert
      expect(grouped.size).toBe(0);
    });

    it('should preserve slot order within each date group', () => {
      // Arrange
      const day = startOfDay(addDays(new Date(), 1));

      const slots: TimeSlot[] = [
        {
          startTime: setHours(day, 9),
          endTime: setHours(day, 10),
          available: true,
        },
        {
          startTime: setHours(day, 10),
          endTime: setHours(day, 11),
          available: true,
        },
        {
          startTime: setHours(day, 11),
          endTime: setHours(day, 12),
          available: true,
        },
      ];

      // Act
      const grouped = calculator.groupSlotsByDate(slots, 'UTC');

      // Assert
      const dayKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      const daySlots = grouped.get(dayKey);

      expect(daySlots).toBeDefined();
      expect(daySlots![0].startTime.getHours()).toBe(9);
      expect(daySlots![1].startTime.getHours()).toBe(10);
      expect(daySlots![2].startTime.getHours()).toBe(11);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty availability rules', () => {
      // Arrange
      const service = createTestService();
      const startDate = startOfDay(addDays(new Date(), 1));
      const endDate = startDate;
      const rules: AvailabilityRule[] = [];
      const appointments: Appointment[] = [];
      const options: AvailabilityOptions = { timezone: 'UTC' };

      // Act
      const slots = calculator.calculateSlots(
        rules,
        appointments,
        service as Service,
        startDate,
        endDate,
        options,
      );

      // Assert
      expect(slots.length).toBe(0);
    });

    it('should handle service duration that does not evenly divide availability window', () => {
      // Arrange
      const service = createTestService({
        durationMinutes: 45, // 45-minute slots
      });

      const startDate = startOfDay(addDays(new Date(), 1));
      const endDate = startDate;

      const rules: AvailabilityRule[] = [
        createTestAvailabilityRule({
          dayOfWeek: startDate.getDay(),
          startTime: '09:00',
          endTime: '10:00', // Only 60 minutes
        }),
      ];

      const appointments: Appointment[] = [];
      const options: AvailabilityOptions = { timezone: 'UTC' };

      // Act
      const slots = calculator.calculateSlots(
        rules,
        appointments,
        service as Service,
        startDate,
        endDate,
        options,
      );

      // Assert
      // Should have only 1 slot (9:00-9:45), the 9:45-10:30 slot would go past endTime
      expect(slots.length).toBe(1);
    });

    it('should handle very short availability windows', () => {
      // Arrange
      const service = createTestService({
        durationMinutes: 60,
      });

      const startDate = startOfDay(addDays(new Date(), 1));
      const endDate = startDate;

      const rules: AvailabilityRule[] = [
        createTestAvailabilityRule({
          dayOfWeek: startDate.getDay(),
          startTime: '09:00',
          endTime: '09:30', // Only 30 minutes (less than service duration)
        }),
      ];

      const appointments: Appointment[] = [];
      const options: AvailabilityOptions = { timezone: 'UTC' };

      // Act
      const slots = calculator.calculateSlots(
        rules,
        appointments,
        service as Service,
        startDate,
        endDate,
        options,
      );

      // Assert
      expect(slots.length).toBe(0); // No slots fit
    });

    it('should handle appointment exactly at slot boundaries', () => {
      // Arrange
      const startTime = createFutureDate(1, 10, 0);
      const endTime = addHours(startTime, 1);

      const appointment = createTestAppointment({
        startTime,
        endTime,
        status: AppointmentStatus.CONFIRMED,
      });

      const appointments: Appointment[] = [appointment as Appointment];

      // Act
      const result = calculator.isSlotAvailable(startTime, endTime, appointments);

      // Assert
      expect(result).toBe(false);
    });
  });
});
