'use client';

export const runtime = 'edge';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, getErrorMessage } from '@/lib/api';
import { Provider, Service, TimeSlot } from '@/types';
import { BookingForm, BookingFormData } from '@/components/booking/BookingForm';
import { BookingSummary } from '@/components/booking/BookingSummary';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';

export default function BookingConfirmPage() {
  const params = useParams();
  const router = useRouter();
  const providerId = params.providerId as string;
  const serviceId = params.serviceId as string;

  const [provider, setProvider] = useState<Provider | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        setError(null);

        // Get selected slot from session storage
        const slotData = sessionStorage.getItem('selectedSlot');
        if (!slotData) {
          router.push(`/book/${providerId}/${serviceId}`);
          return;
        }

        const slot = JSON.parse(slotData) as TimeSlot;
        setSelectedSlot(slot);

        // Load provider and service
        const [providerData, serviceData] = await Promise.all([
          api.providers.get(providerId),
          api.services.get(serviceId),
        ]);

        setProvider(providerData);
        setService(serviceData);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [providerId, serviceId, router]);

  const handleSubmit = async (formData: BookingFormData) => {
    if (!selectedSlot) return;

    try {
      setIsSubmitting(true);

      // Create booking
      const appointment = await api.bookings.create({
        providerId,
        serviceId,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        clientName: formData.clientName,
        clientEmail: formData.clientEmail,
        clientPhone: formData.clientPhone,
        notes: formData.notes,
      });

      // Clear session storage
      sessionStorage.removeItem('selectedSlot');

      // Redirect to confirmation page
      router.push(`/book/confirmation/${appointment.id}`);
    } catch (err) {
      setIsSubmitting(false);
      throw err; // Let BookingForm handle the error display
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading booking details...</p>
        </div>
      </div>
    );
  }

  if (error || !provider || !service || !selectedSlot) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-destructive mb-2">
                Invalid Booking
              </h2>
              <p className="text-muted-foreground mb-4">
                {error || 'Please select a date and time first.'}
              </p>
              <Button asChild variant="outline">
                <Link href={`/book/${providerId}/${serviceId}`}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Time Selection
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
            <Button
              asChild
              variant="ghost"
              size="sm"
              disabled={isSubmitting}
            >
              <Link href={`/book/${providerId}/${serviceId}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
          </div>
          <div>
            <h1 className="text-2xl font-bold">Complete Your Booking</h1>
            <p className="text-muted-foreground">
              Please provide your information to confirm the appointment
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Left: Booking Form */}
          <div className="lg:col-span-2">
            <BookingForm
              onSubmit={handleSubmit}
              isLoading={isSubmitting}
              requiresPayment={service.price > 0}
            />
          </div>

          {/* Right: Booking Summary */}
          <div className="lg:col-span-1">
            <BookingSummary
              provider={provider}
              service={service}
              selectedSlot={selectedSlot}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
