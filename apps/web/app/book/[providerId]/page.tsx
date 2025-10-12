'use client';

export const runtime = 'edge';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api, getErrorMessage } from '@/lib/api';
import { Provider, Service } from '@/types';
import { ServiceCard } from '@/components/booking/ServiceCard';
import { Card, CardContent } from '@/components/ui/card';
import { Mail, Globe, MapPin, Loader2 } from 'lucide-react';
import { getInitials } from '@/lib/utils';

export default function ProviderBookingPage() {
  const params = useParams();
  const providerId = params.providerId as string;

  const [provider, setProvider] = useState<Provider | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        setError(null);

        const [providerData, servicesData] = await Promise.all([
          api.providers.get(providerId),
          api.providers.getServices(providerId),
        ]);

        setProvider(providerData);
        setServices(servicesData.filter((s) => s.isActive));
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [providerId]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading provider information...</p>
        </div>
      </div>
    );
  }

  if (error || !provider) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-destructive mb-2">
                Provider Not Found
              </h2>
              <p className="text-muted-foreground">
                {error || 'The provider you are looking for does not exist.'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const providerName = provider.businessName || `${provider.firstName} ${provider.lastName}`;

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex items-start gap-6">
            {/* Provider Avatar */}
            <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              {provider.profileImage ? (
                <img
                  src={provider.profileImage}
                  alt={providerName}
                  className="h-20 w-20 rounded-full object-cover"
                />
              ) : (
                <span className="text-2xl font-bold text-primary">
                  {getInitials(providerName)}
                </span>
              )}
            </div>

            {/* Provider Info */}
            <div className="flex-1">
              <h1 className="text-3xl font-bold mb-2">{providerName}</h1>
              {provider.bio && (
                <p className="text-muted-foreground mb-4">{provider.bio}</p>
              )}

              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                {provider.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4" />
                    <span>{provider.email}</span>
                  </div>
                )}
                {provider.website && (
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4" />
                    <a
                      href={provider.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-primary hover:underline"
                    >
                      Website
                    </a>
                  </div>
                )}
                {provider.timezone && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    <span>{provider.timezone}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Services */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h2 className="text-2xl font-bold mb-6">Available Services</h2>

        {services.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">
                No services are currently available for booking.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <ServiceCard
                key={service.id}
                service={service}
                providerId={providerId}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
