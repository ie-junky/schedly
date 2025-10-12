'use client';

import { format, parseISO } from 'date-fns';
import { Calendar, Clock, DollarSign, MapPin, User } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Service, Provider, TimeSlot } from '@/types';
import { formatCurrency, formatDuration, getInitials } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';

interface BookingSummaryProps {
  provider: Provider;
  service: Service;
  selectedSlot: TimeSlot;
  timezone?: string;
}

export function BookingSummary({
  provider,
  service,
  selectedSlot,
  timezone = Intl.DateTimeFormat().resolvedOptions().timeZone,
}: BookingSummaryProps) {
  const startTime = parseISO(selectedSlot.startTime);
  const providerName = provider.businessName || `${provider.firstName} ${provider.lastName}`;

  return (
    <Card className="sticky top-4">
      <CardHeader>
        <CardTitle>Booking Summary</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Provider Info */}
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
            {provider.profileImage ? (
              <img
                src={provider.profileImage}
                alt={providerName}
                className="h-12 w-12 rounded-full object-cover"
              />
            ) : (
              <span className="text-lg font-semibold text-primary">
                {getInitials(providerName)}
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate">{providerName}</p>
            <p className="text-sm text-muted-foreground truncate">{service.name}</p>
          </div>
        </div>

        <Separator />

        {/* Booking Details */}
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div>
              <p className="font-medium">{format(startTime, 'EEEE, MMMM d, yyyy')}</p>
              <p className="text-sm text-muted-foreground">
                {format(startTime, 'h:mm a')}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Clock className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div>
              <p className="font-medium">{formatDuration(service.durationMinutes)}</p>
              <p className="text-sm text-muted-foreground">Duration</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div>
              <p className="font-medium">{timezone}</p>
              <p className="text-sm text-muted-foreground">Time zone</p>
            </div>
          </div>

          {service.price > 0 && (
            <div className="flex items-start gap-3">
              <DollarSign className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-medium">
                  {formatCurrency(service.price, service.currency)}
                </p>
                <p className="text-sm text-muted-foreground">Total price</p>
              </div>
            </div>
          )}
        </div>

        {service.description && (
          <>
            <Separator />
            <div>
              <p className="text-sm font-medium mb-1">About this service</p>
              <p className="text-sm text-muted-foreground">{service.description}</p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
