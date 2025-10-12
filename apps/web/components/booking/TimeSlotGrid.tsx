'use client';

import { useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TimeSlot } from '@/types';

interface TimeSlotGridProps {
  slots: TimeSlot[];
  selectedSlot: TimeSlot | null;
  onSelectSlot: (slot: TimeSlot) => void;
  isLoading?: boolean;
}

export function TimeSlotGrid({
  slots,
  selectedSlot,
  onSelectSlot,
  isLoading = false,
}: TimeSlotGridProps) {
  // Group slots by time period
  const slotsByPeriod = useMemo(() => {
    const morning: TimeSlot[] = [];
    const afternoon: TimeSlot[] = [];
    const evening: TimeSlot[] = [];

    slots.forEach((slot) => {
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
  }, [slots]);

  const formatSlotTime = (slot: TimeSlot) => {
    return format(parseISO(slot.startTime), 'h:mm a');
  };

  const isSlotSelected = (slot: TimeSlot) => {
    return selectedSlot?.startTime === slot.startTime;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="text-sm text-muted-foreground">Loading available times...</p>
        </div>
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <div className="text-center py-12">
        <Clock className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
        <p className="text-muted-foreground">
          No available time slots for this date.
        </p>
        <p className="text-sm text-muted-foreground mt-1">
          Please select a different date.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Morning Slots */}
      {slotsByPeriod.morning.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-muted-foreground mb-3 uppercase tracking-wide">
            Morning
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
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
          <h4 className="text-sm font-semibold text-muted-foreground mb-3 uppercase tracking-wide">
            Afternoon
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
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
          <h4 className="text-sm font-semibold text-muted-foreground mb-3 uppercase tracking-wide">
            Evening
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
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
        'px-4 py-3 text-sm rounded-lg font-medium transition-all',
        'border-2 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2',
        slot.available
          ? isSelected
            ? 'bg-primary text-primary-foreground border-primary shadow-md scale-105'
            : 'bg-background border-border hover:border-primary hover:shadow-md hover:scale-105'
          : 'bg-muted text-muted-foreground border-transparent cursor-not-allowed opacity-50',
      )}
    >
      {formatTime(slot)}
    </button>
  );
}
