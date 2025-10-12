'use client';

export const runtime = 'edge';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api, getErrorMessage } from '@/lib/api';
import { Appointment } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle2, Calendar, Clock, Mail, Phone, MapPin, Loader2, User, FileText } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { formatCurrency, formatDuration } from '@/lib/utils';
import Link from 'next/link';

export default function BookingConfirmationPage() {
  const params = useParams();
  const appointmentId = params.appointmentId as string;

  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadAppointment() {
      try {
        setIsLoading(true);
        setError(null);
        const data = await api.bookings.get(appointmentId);
        setAppointment(data);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setIsLoading(false);
      }
    }

    loadAppointment();
  }, [appointmentId]);

  const handleAddToCalendar = () => {
    if (!appointment) return;

    const startTime = parseISO(appointment.startTime);
    const endTime = parseISO(appointment.endTime);

    // Create Google Calendar URL
    const title = encodeURIComponent(appointment.service?.name || 'Appointment');
    const details = encodeURIComponent(
      `Booking with ${appointment.provider?.businessName || appointment.provider?.firstName}\n\n${appointment.notes || ''}`,
    );
    const dates = `${format(startTime, "yyyyMMdd'T'HHmmss")}/${format(endTime, "yyyyMMdd'T'HHmmss")}`;

    const googleCalendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&dates=${dates}`;

    window.open(googleCalendarUrl, '_blank');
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

  if (error || !appointment) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-destructive mb-2">
                Booking Not Found
              </h2>
              <p className="text-muted-foreground">
                {error || 'The booking you are looking for does not exist.'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const startTime = parseISO(appointment.startTime);
  const providerName = appointment.provider?.businessName ||
    `${appointment.provider?.firstName} ${appointment.provider?.lastName}`;

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Success Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 mb-4">
            <CheckCircle2 className="h-10 w-10 text-green-600" />
          </div>
          <h1 className="text-3xl font-bold mb-2">Booking Confirmed!</h1>
          <p className="text-lg text-muted-foreground">
            Your appointment has been successfully scheduled
          </p>
        </div>

        {/* Appointment Details */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Appointment Details</CardTitle>
            <CardDescription>
              Confirmation #{appointmentId.slice(0, 8).toUpperCase()}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Service */}
            <div className="flex items-start gap-3">
              <FileText className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-semibold">{appointment.service?.name}</p>
                <p className="text-sm text-muted-foreground">Service</p>
              </div>
            </div>

            {/* Provider */}
            <div className="flex items-start gap-3">
              <User className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-semibold">{providerName}</p>
                <p className="text-sm text-muted-foreground">Provider</p>
              </div>
            </div>

            {/* Date & Time */}
            <div className="flex items-start gap-3">
              <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-semibold">
                  {format(startTime, 'EEEE, MMMM d, yyyy')}
                </p>
                <p className="text-sm text-muted-foreground">
                  {format(startTime, 'h:mm a')}
                </p>
              </div>
            </div>

            {/* Duration */}
            {appointment.service && (
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {formatDuration(appointment.service.durationMinutes)}
                  </p>
                  <p className="text-sm text-muted-foreground">Duration</p>
                </div>
              </div>
            )}

            {/* Location/Timezone */}
            <div className="flex items-start gap-3">
              <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-semibold">
                  {appointment.provider?.timezone || 'Virtual'}
                </p>
                <p className="text-sm text-muted-foreground">Time zone</p>
              </div>
            </div>

            {/* Price */}
            {appointment.price > 0 && (
              <div className="pt-4 border-t">
                <div className="flex justify-between items-center">
                  <span className="font-semibold">Total</span>
                  <span className="text-xl font-bold">
                    {formatCurrency(appointment.price, appointment.currency)}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Payment status: {appointment.paymentStatus}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Contact Information */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Your Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <User className="h-5 w-5 text-muted-foreground" />
              <span>{appointment.clientName}</span>
            </div>
            <div className="flex items-center gap-3">
              <Mail className="h-5 w-5 text-muted-foreground" />
              <span>{appointment.clientEmail}</span>
            </div>
            {appointment.clientPhone && (
              <div className="flex items-center gap-3">
                <Phone className="h-5 w-5 text-muted-foreground" />
                <span>{appointment.clientPhone}</span>
              </div>
            )}
            {appointment.notes && (
              <div className="pt-3 border-t">
                <p className="text-sm font-medium mb-1">Notes</p>
                <p className="text-sm text-muted-foreground">{appointment.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Next Steps */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>What's Next?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <div className="flex gap-3">
              <Mail className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <p>
                A confirmation email has been sent to{' '}
                <span className="font-medium text-foreground">
                  {appointment.clientEmail}
                </span>
              </p>
            </div>
            <div className="flex gap-3">
              <Calendar className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <p>
                Add this appointment to your calendar so you don't forget
              </p>
            </div>
            <div className="flex gap-3">
              <Clock className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <p>
                Please arrive on time or join the meeting at the scheduled time
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button onClick={handleAddToCalendar} size="lg" className="flex-1">
            <Calendar className="mr-2 h-4 w-4" />
            Add to Calendar
          </Button>
          <Button asChild variant="outline" size="lg" className="flex-1">
            <Link href={`/book/${appointment.providerId}`}>
              Book Another Appointment
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
