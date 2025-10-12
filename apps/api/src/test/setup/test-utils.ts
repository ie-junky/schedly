import { addDays, addHours, addMinutes } from 'date-fns';

/**
 * Create a date in the future for testing
 */
export const createFutureDate = (daysFromNow = 1, hours = 9, minutes = 0): Date => {
  const date = addDays(new Date(), daysFromNow);
  date.setHours(hours, minutes, 0, 0);
  return date;
};

/**
 * Create a date in the past for testing
 */
export const createPastDate = (daysAgo = 1, hours = 9, minutes = 0): Date => {
  const date = addDays(new Date(), -daysAgo);
  date.setHours(hours, minutes, 0, 0);
  return date;
};

/**
 * Create a time range for testing
 */
export interface TimeRange {
  start: Date;
  end: Date;
}

export const createTimeRange = (
  startDaysFromNow = 1,
  durationHours = 1,
): TimeRange => {
  const start = createFutureDate(startDaysFromNow);
  const end = addHours(start, durationHours);
  return { start, end };
};

/**
 * Create overlapping time ranges for conflict testing
 */
export const createOverlappingRanges = (): {
  first: TimeRange;
  overlapping: TimeRange;
  adjacent: TimeRange;
  separate: TimeRange;
} => {
  const baseStart = createFutureDate(1, 10, 0);

  return {
    first: {
      start: baseStart,
      end: addHours(baseStart, 1),
    },
    overlapping: {
      start: addMinutes(baseStart, 30),
      end: addMinutes(baseStart, 90),
    },
    adjacent: {
      start: addHours(baseStart, 1),
      end: addHours(baseStart, 2),
    },
    separate: {
      start: addHours(baseStart, 3),
      end: addHours(baseStart, 4),
    },
  };
};

/**
 * Wait for async operations to complete
 */
export const waitForAsync = (ms = 10): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

/**
 * Suppress console errors during tests
 */
export const suppressConsoleError = (): jest.SpyInstance => {
  return jest.spyOn(console, 'error').mockImplementation(() => {});
};

/**
 * Restore console after suppression
 */
export const restoreConsole = (spy: jest.SpyInstance): void => {
  spy.mockRestore();
};

/**
 * Mock setImmediate for testing async notifications
 */
export const mockSetImmediate = (): jest.SpyInstance => {
  return jest.spyOn(global, 'setImmediate').mockImplementation((callback: any) => {
    callback();
    return {} as NodeJS.Immediate;
  });
};

/**
 * Create a mock for date-fns functions to control time
 */
export const createMockDate = (mockDate: Date) => {
  const RealDate = Date;

  // @ts-ignore
  global.Date = class extends RealDate {
    constructor(...args: any[]) {
      if (args.length === 0) {
        super(mockDate.getTime());
      } else {
        super(...args);
      }
    }

    static now() {
      return mockDate.getTime();
    }
  };

  return () => {
    global.Date = RealDate;
  };
};

/**
 * Assert that an error was thrown with a specific message
 */
export const expectError = async (
  fn: () => Promise<any>,
  expectedMessage?: string,
): Promise<Error> => {
  try {
    await fn();
    throw new Error('Expected function to throw an error, but it did not');
  } catch (error) {
    if (expectedMessage && !error.message.includes(expectedMessage)) {
      throw new Error(
        `Expected error message to include "${expectedMessage}", but got "${error.message}"`,
      );
    }
    return error;
  }
};

/**
 * Deep clone an object for testing
 */
export const deepClone = <T>(obj: T): T => {
  return JSON.parse(JSON.stringify(obj));
};

/**
 * Generate a random ID for testing
 */
export const generateTestId = (prefix = 'test'): string => {
  return `${prefix}_${Math.random().toString(36).substr(2, 9)}`;
};
