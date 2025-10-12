'use client';

import { useState, useMemo } from 'react';
import { format, parseISO, isSameDay, startOfDay, endOfDay } from 'date-fns';
import { Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TimeSlot {
  startTime: string;
  endTime: string;
  available: boolean;
}

interface TimeSlotPickerProps {
  slots: TimeSlot[];
  selectedSlot: TimeSlot | null;
  onSelectSlot: (slot: TimeSlot) => void;
  isLoading?: boolean;
  timezone?: string;
}

export function TimeSlotPicker({
  slots,
  selectedSlot,
  onSelectSlot,
  isLoading = false,
  timezone = Intl.DateTimeFormat().resolvedOptions().timeZone,
}: TimeSlotPickerProps) {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // Group slots by date
  const slotsByDate = useMemo(() => {
    const grouped = new Map<string, TimeSlot[]>();

    slots.forEach((slot) => {
      const date = startOfDay(parseISO(slot.startTime));
      const dateKey = format(date, 'yyyy-MM-dd');

      if (!grouped.has(dateKey)) {
        grouped.set(dateKey, []);
      }
      grouped.get(dateKey)!.push(slot);
    });

    return grouped;
  }, [slots]);

  // Get available dates
  const availableDates = Array.from(slotsByDate.keys()).map((dateStr) =>
    parseISO(dateStr),
  );

  // Get slots for selected date
  const selectedDateKey = format(selectedDate, 'yyyy-MM-dd');
  const slotsForSelectedDate = slotsByDate.get(selectedDateKey) || [];

  // Group slots by time period
  const slotsByPeriod = useMemo(() => {
    const morning: TimeSlot[] = [];
    const afternoon: TimeSlot[] = [];
    const evening: TimeSlot[] = [];

    slotsForSelectedDate.forEach((slot) => {
      const hour = parseISO(slot.startTime).getHours();

      if (hour < 12) {
        morning.push(slot);
      } else if (hour < 17) {
        afternoon.push(slot);
      } else {
        evening.push(slot);
      }
    });

    return { morning, afternoon, evening };
  }, [slotsForSelectedDate]);

  const formatSlotTime = (slot: TimeSlot) => {
    return format(parseISO(slot.startTime), 'h:mm a');
  };

  const isSlotSelected = (slot: TimeSlot) => {
    return selectedSlot?.startTime === slot.startTime;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Date Selection */}
      <div>
        <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Calendar className="h-5 w-5" />
          Select Date
        </h3>
        <div className="grid grid-cols-7 gap-2">
          {availableDates.slice(0, 14).map((date) => {
            const isSelected = isSameDay(date, selectedDate);
            const hasSlots = slotsByDate.has(format(date, 'yyyy-MM-dd'));

            return (
              <button
                key={date.toISOString()}
                onClick={() => setSelectedDate(date)}
                disabled={!hasSlots}
                className={cn(
                  'flex flex-col items-center p-2 rounded-lg transition-colors',
                  'hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary',
                  isSelected && 'bg-primary text-white hover:bg-primary/90',
                  !hasSlots && 'opacity-50 cursor-not-allowed',
                )}
              >
                <span className="text-xs uppercase">
                  {format(date, 'EEE')}
                </span>
                <span className="text-lg font-semibold">
                  {format(date, 'd')}
                </span>
                <span className="text-xs">
                  {format(date, 'MMM')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Time Slots */}
      <div>
        <h3 className="text-lg font-semibold mb-3">
          Available Times for {format(selectedDate, 'EEEE, MMMM d')}
        </h3>

        {slotsForSelectedDate.length === 0 ? (
          <p className="text-gray-500 text-center py-8">
            No available time slots for this date
          </p>
        ) : (
          <div className="space-y-4">
            {/* Morning Slots */}
            {slotsByPeriod.morning.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-gray-600 mb-2">
                  Morning
                </h4>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {slotsByPeriod.morning.map((slot) => (
                    <TimeSlotButton
                      key={slot.startTime}
                      slot={slot}
                      isSelected={isSlotSelected(slot)}
                      onSelect={onSelectSlot}
                      formatTime={formatSlotTime}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Afternoon Slots */}
            {slotsByPeriod.afternoon.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-gray-600 mb-2">
                  Afternoon
                </h4>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {slotsByPeriod.afternoon.map((slot) => (
                    <TimeSlotButton
                      key={slot.startTime}
                      slot={slot}
                      isSelected={isSlotSelected(slot)}
                      onSelect={onSelectSlot}
                      formatTime={formatSlotTime}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Evening Slots */}
            {slotsByPeriod.evening.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-gray-600 mb-2">
                  Evening
                </h4>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {slotsByPeriod.evening.map((slot) => (
                    <TimeSlotButton
                      key={slot.startTime}
                      slot={slot}
                      isSelected={isSlotSelected(slot)}
                      onSelect={onSelectSlot}
                      formatTime={formatSlotTime}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Timezone Notice */}
      <div className="text-sm text-gray-500 text-center">
        Times shown in {timezone}
      </div>
    </div>
  );
}

interface TimeSlotButtonProps {
  slot: TimeSlot;
  isSelected: boolean;
  onSelect: (slot: TimeSlot) => void;
  formatTime: (slot: TimeSlot) => string;
}

function TimeSlotButton({
  slot,
  isSelected,
  onSelect,
  formatTime,
}: TimeSlotButtonProps) {
  return (
    <button
      onClick={() => onSelect(slot)}
      disabled={!slot.available}
      className={cn(
        'px-3 py-2 text-sm rounded-lg font-medium transition-all',
        'hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary',
        slot.available
          ? isSelected
            ? 'bg-primary text-white shadow-md'
            : 'bg-white border border-gray-300 hover:border-primary'
          : 'bg-gray-100 text-gray-400 cursor-not-allowed',
      )}
    >
      {formatTime(slot)}
    </button>
  );
}