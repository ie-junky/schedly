'use client';

import { Service } from '@/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Clock, DollarSign } from 'lucide-react';
import { formatCurrency, formatDuration } from '@/lib/utils';
import Link from 'next/link';

interface ServiceCardProps {
  service: Service;
  providerId: string;
  onBook?: (serviceId: string) => void;
}

export function ServiceCard({ service, providerId, onBook }: ServiceCardProps) {
  const handleBook = () => {
    if (onBook) {
      onBook(service.id);
    }
  };

  return (
    <Card className="hover:shadow-lg transition-shadow">
      <CardHeader>
        <CardTitle className="text-xl">{service.name}</CardTitle>
        {service.description && (
          <CardDescription className="text-base mt-2">
            {service.description}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-6 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            <span>{formatDuration(service.durationMinutes)}</span>
          </div>
          <div className="flex items-center gap-2">
            <DollarSign className="h-4 w-4" />
            <span className="font-semibold text-foreground">
              {formatCurrency(service.price, service.currency)}
            </span>
          </div>
        </div>
      </CardContent>
      <CardFooter>
        {onBook ? (
          <Button onClick={handleBook} size="lg" className="w-full">
            Book Now
          </Button>
        ) : (
          <Button asChild size="lg" className="w-full">
            <Link href={`/book/${providerId}/${service.id}`}>
              Book Now
            </Link>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
