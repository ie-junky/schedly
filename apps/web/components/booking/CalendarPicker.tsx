'use client';

import { useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { format, isSameDay, parseISO, startOfDay } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import 'react-day-picker/dist/style.css';

interface CalendarPickerProps {
  availableDates: string[]; // ISO date strings
  selectedDate: Date | null;
  onSelectDate: (date: Date) => void;
  minDate?: Date;
  maxDate?: Date;
}

export function CalendarPicker({
  availableDates,
  selectedDate,
  onSelectDate,
  minDate = new Date(),
  maxDate,
}: CalendarPickerProps) {
  const [month, setMonth] = useState<Date>(selectedDate || new Date());

  // Convert available dates to Date objects for comparison
  const availableDateObjects = availableDates.map((dateStr) =>
    startOfDay(parseISO(dateStr)),
  );

  // Check if a date is available
  const isDateAvailable = (date: Date) => {
    return availableDateObjects.some((availableDate) =>
      isSameDay(availableDate, date),
    );
  };

  // Disable dates that are not available
  const disabledDays = [
    { before: minDate },
    ...(maxDate ? [{ after: maxDate }] : []),
    (date: Date) => !isDateAvailable(date),
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-lg font-semibold">
        <CalendarIcon className="h-5 w-5" />
        <span>Select a Date</span>
      </div>
      <div className="flex justify-center">
        <DayPicker
          mode="single"
          selected={selectedDate || undefined}
          onSelect={(date) => date && onSelectDate(date)}
          month={month}
          onMonthChange={setMonth}
          disabled={disabledDays}
          modifiers={{
            available: isDateAvailable,
          }}
          modifiersClassNames={{
            available: 'bg-primary/10 font-semibold',
            selected: 'bg-primary text-primary-foreground hover:bg-primary',
            today: 'border-2 border-primary',
          }}
          className={cn(
            'p-3 border rounded-lg bg-card',
            '[&_.rdp-day]:rounded-lg',
            '[&_.rdp-day]:h-10',
            '[&_.rdp-day]:w-10',
            '[&_.rdp-day_button]:h-full',
            '[&_.rdp-day_button]:w-full',
            '[&_.rdp-day_button]:font-normal',
            '[&_.rdp-day_button:hover]:bg-accent',
            '[&_.rdp-day_button:hover]:text-accent-foreground',
            '[&_.rdp-day_button.rdp-day_selected]:bg-primary',
            '[&_.rdp-day_button.rdp-day_selected]:text-primary-foreground',
            '[&_.rdp-day_button.rdp-day_selected:hover]:bg-primary/90',
            '[&_.rdp-day_button:disabled]:opacity-40',
            '[&_.rdp-day_button:disabled]:cursor-not-allowed',
            '[&_.rdp-nav_button]:h-8',
            '[&_.rdp-nav_button]:w-8',
            '[&_.rdp-nav_button:hover]:bg-accent',
            '[&_.rdp-head_cell]:font-medium',
            '[&_.rdp-head_cell]:text-muted-foreground',
          )}
        />
      </div>
      {availableDateObjects.length === 0 && (
        <p className="text-center text-sm text-muted-foreground">
          No available dates. Please check back later.
        </p>
      )}
    </div>
  );
}
