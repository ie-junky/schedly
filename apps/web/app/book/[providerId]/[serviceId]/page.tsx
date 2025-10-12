'use client';

export const runtime = 'edge';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, getErrorMessage } from '@/lib/api';
import { Provider, Service, TimeSlot } from '@/types';
import { CalendarPicker } from '@/components/booking/CalendarPicker';
import { TimeSlotGrid } from '@/components/booking/TimeSlotGrid';
import { BookingSummary } from '@/components/booking/BookingSummary';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { format, addDays, startOfDay } from 'date-fns';

export default function TimeSlotSelectionPage() {
  const params = useParams();
  const router = useRouter();
  const providerId = params.providerId as string;
  const serviceId = params.serviceId as string;

  const [provider, setProvider] = useState<Provider | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSlotsLoading, setIsSlotsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load provider and service on mount
  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        setError(null);

        const [providerData, serviceData] = await Promise.all([
          api.providers.get(providerId),
          api.services.get(serviceId),
        ]);

        setProvider(providerData);
        setService(serviceData);

        // Load initial availability (next 14 days)
        await loadAvailability(new Date(), addDays(new Date(), 14));
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [providerId, serviceId]);

  // Load availability for date range
  const loadAvailability = async (startDate: Date, endDate: Date) => {
    try {
      setIsSlotsLoading(true);
      const slotsData = await api.availability.getSlots({
        providerId,
        serviceId,
        startDate: format(startDate, 'yyyy-MM-dd'),
        endDate: format(endDate, 'yyyy-MM-dd'),
      });
      setSlots(slotsData);

      // Auto-select first available date if none selected
      if (!selectedDate && slotsData.length > 0) {
        const firstSlotDate = startOfDay(new Date(slotsData[0].startTime));
        setSelectedDate(firstSlotDate);
      }
    } catch (err) {
      console.error('Failed to load availability:', err);
    } finally {
      setIsSlotsLoading(false);
    }
  };

  // Handle date selection
  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
    setSelectedSlot(null); // Clear slot selection when date changes
  };

  // Handle slot selection
  const handleSlotSelect = (slot: TimeSlot) => {
    setSelectedSlot(slot);
  };

  // Handle continue to booking form
  const handleContinue = () => {
    if (selectedSlot) {
      // Store selected slot in session storage for next page
      sessionStorage.setItem('selectedSlot', JSON.stringify(selectedSlot));
      router.push(`/book/${providerId}/${serviceId}/confirm`);
    }
  };

  // Get available dates for calendar
  const availableDates = Array.from(
    new Set(
      slots
        .filter((slot) => slot.available)
        .map((slot) => format(startOfDay(new Date(slot.startTime)), 'yyyy-MM-dd')),
    ),
  );

  // Get slots for selected date
  const slotsForSelectedDate = selectedDate
    ? slots.filter((slot) => {
        const slotDate = startOfDay(new Date(slot.startTime));
        return format(slotDate, 'yyyy-MM-dd') === format(selectedDate, 'yyyy-MM-dd');
      })
    : [];

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading service information...</p>
        </div>
      </div>
    );
  }

  if (error || !provider || !service) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-destructive mb-2">
                Service Not Found
              </h2>
              <p className="text-muted-foreground mb-4">
                {error || 'The service you are looking for does not exist.'}
              </p>
              <Button asChild variant="outline">
                <Link href={`/book/${providerId}`}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Services
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4 mb-4">
            <Button asChild variant="ghost" size="sm">
              <Link href={`/book/${providerId}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
          </div>
          <div>
            <h1 className="text-2xl font-bold">{service.name}</h1>
            <p className="text-muted-foreground">
              Select a date and time for your appointment
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Left: Date and Time Selection */}
          <div className="lg:col-span-2 space-y-8">
            {/* Calendar */}
            <Card>
              <CardContent className="pt-6">
                <CalendarPicker
                  availableDates={availableDates}
                  selectedDate={selectedDate}
                  onSelectDate={handleDateSelect}
                />
              </CardContent>
            </Card>

            {/* Time Slots */}
            {selectedDate && (
              <Card>
                <CardContent className="pt-6">
                  <TimeSlotGrid
                    slots={slotsForSelectedDate}
                    selectedSlot={selectedSlot}
                    onSelectSlot={handleSlotSelect}
                    isLoading={isSlotsLoading}
                  />
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right: Booking Summary */}
          <div className="lg:col-span-1">
            {selectedSlot ? (
              <div className="space-y-4">
                <BookingSummary
                  provider={provider}
                  service={service}
                  selectedSlot={selectedSlot}
                />
                <Button
                  onClick={handleContinue}
                  size="lg"
                  className="w-full"
                >
                  Continue
                </Button>
              </div>
            ) : (
              <Card>
                <CardContent className="pt-6 text-center">
                  <p className="text-muted-foreground">
                    Select a date and time to continue
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
