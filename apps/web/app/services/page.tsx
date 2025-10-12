'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar, Loader2, Plus, Trash2, Edit2, DollarSign, Clock, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { formatCurrency } from '@/lib/currency';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://schedly-api.whitelake.workers.dev';

interface Service {
  id: string;
  name: string;
  description: string | null;
  duration: number;
  price: number;
  currency: string;
  isActive: boolean;
  requiresPayment: boolean;
  maxAdvanceBookingDays: number | null;
  minNoticeHours: number | null;
}

export default function ServicesPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAddingService, setIsAddingService] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    duration: 60,
    price: 0,
    currency: 'USD',
    requiresPayment: false,
    maxAdvanceBookingDays: 30,
    minNoticeHours: 24,
  });

  useEffect(() => {
    checkAuthAndLoadServices();
  }, []);

  const checkAuthAndLoadServices = async () => {
    const token = localStorage.getItem('accessToken');
    const storedUser = localStorage.getItem('user');

    if (!token || !storedUser) {
      router.push('/login');
      return;
    }

    try {
      setUser(JSON.parse(storedUser));

      // Fetch services
      const response = await fetch(`${API_URL}/api/providers/me/services`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setServices(data.data || []);
      }

      setIsLoading(false);
    } catch (err) {
      console.error('Services error:', err);
      setError('Failed to load services');
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      duration: 60,
      price: 0,
      currency: 'USD',
      requiresPayment: false,
      maxAdvanceBookingDays: 30,
      minNoticeHours: 24,
    });
    setIsAddingService(false);
    setEditingService(null);
  };

  const handleEdit = (service: Service) => {
    setEditingService(service);
    setFormData({
      name: service.name,
      description: service.description || '',
      duration: service.duration,
      price: service.price / 100, // Convert cents to dollars
      currency: service.currency,
      requiresPayment: service.requiresPayment,
      maxAdvanceBookingDays: service.maxAdvanceBookingDays || 30,
      minNoticeHours: service.minNoticeHours || 24,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);

    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }

    try {
      const url = editingService
        ? `${API_URL}/api/providers/me/services/${editingService.id}`
        : `${API_URL}/api/providers/me/services`;

      const method = editingService ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name,
          description: formData.description || null,
          duration: formData.duration,
          price: Math.round(formData.price * 100), // Convert dollars to cents
          currency: formData.currency,
          requiresPayment: formData.requiresPayment,
          maxAdvanceBookingDays: formData.maxAdvanceBookingDays || null,
          minNoticeHours: formData.minNoticeHours || null,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save service');
      }

      // Reload services
      await checkAuthAndLoadServices();
      resetForm();
    } catch (err: any) {
      setError(err?.message || err?.error || (typeof err === 'string' ? err : 'Failed to save service'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (serviceId: string) => {
    if (!confirm('Are you sure you want to delete this service?')) {
      return;
    }

    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/providers/me/services/${serviceId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete service');
      }

      // Reload services
      await checkAuthAndLoadServices();
    } catch (err: any) {
      setError(err.message || 'Failed to delete service');
    }
  };

  const handleToggleActive = async (service: Service) => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/providers/me/services/${service.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...service,
          isActive: !service.isActive,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update service');
      }

      // Reload services
      await checkAuthAndLoadServices();
    } catch (err: any) {
      setError(err.message || 'Failed to update service');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading services...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      {/* Navigation */}
      <nav className="border-b bg-white sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Dashboard
                </Link>
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-6 w-6 text-primary" />
              <span className="text-xl font-bold">Schedly</span>
            </div>
            <span className="text-sm text-muted-foreground">{user?.email}</span>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Manage Services</h1>
          <p className="text-muted-foreground">
            Define the services you offer to your clients
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive">
            {error}
          </div>
        )}

        {/* Add/Edit Service Form */}
        {(isAddingService || editingService) && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>{editingService ? 'Edit Service' : 'Add New Service'}</CardTitle>
              <CardDescription>
                {editingService ? 'Update service details' : 'Create a new service offering'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Service Name *</Label>
                    <Input
                      id="name"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g., 60-Minute Consultation"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="duration">Duration (minutes) *</Label>
                    <Input
                      id="duration"
                      type="number"
                      required
                      min="15"
                      step="15"
                      value={formData.duration}
                      onChange={(e) => setFormData({ ...formData, duration: parseInt(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Describe what this service includes..."
                    rows={3}
                  />
                </div>

                <div className="grid md:grid-cols-4 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="price">Price *</Label>
                    <Input
                      id="price"
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="currency">Currency *</Label>
                    <select
                      id="currency"
                      value={formData.currency}
                      onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                      className="w-full px-3 py-2 border rounded-md"
                      required
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="CAD">CAD ($)</option>
                      <option value="AUD">AUD ($)</option>
                      <option value="JPY">JPY (¥)</option>
                      <option value="CNY">CNY (¥)</option>
                      <option value="INR">INR (₹)</option>
                      <option value="BRL">BRL (R$)</option>
                      <option value="MXN">MXN ($)</option>
                      <option value="ZAR">ZAR (R)</option>
                      <option value="SGD">SGD ($)</option>
                      <option value="NZD">NZD ($)</option>
                      <option value="CHF">CHF (Fr)</option>
                      <option value="SEK">SEK (kr)</option>
                      <option value="NOK">NOK (kr)</option>
                      <option value="DKK">DKK (kr)</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="maxAdvanceBookingDays">Max Advance Booking (days)</Label>
                    <Input
                      id="maxAdvanceBookingDays"
                      type="number"
                      min="1"
                      value={formData.maxAdvanceBookingDays}
                      onChange={(e) => setFormData({ ...formData, maxAdvanceBookingDays: parseInt(e.target.value) })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="minNoticeHours">Min Notice (hours)</Label>
                    <Input
                      id="minNoticeHours"
                      type="number"
                      min="0"
                      value={formData.minNoticeHours}
                      onChange={(e) => setFormData({ ...formData, minNoticeHours: parseInt(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="requiresPayment"
                    checked={formData.requiresPayment}
                    onChange={(e) => setFormData({ ...formData, requiresPayment: e.target.checked })}
                    className="rounded"
                  />
                  <Label htmlFor="requiresPayment" className="cursor-pointer">
                    Require payment when booking
                  </Label>
                </div>

                <div className="flex gap-3">
                  <Button type="submit" disabled={isSaving}>
                    {isSaving ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      editingService ? 'Update Service' : 'Add Service'
                    )}
                  </Button>
                  <Button type="button" variant="outline" onClick={resetForm}>
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Add Service Button */}
        {!isAddingService && !editingService && (
          <div className="mb-6">
            <Button onClick={() => setIsAddingService(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Service
            </Button>
          </div>
        )}

        {/* Services List */}
        {services.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <div className="flex flex-col items-center gap-4">
                <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                  <Calendar className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold mb-2">No services yet</h3>
                  <p className="text-muted-foreground mb-4">
                    Add your first service to start accepting bookings
                  </p>
                  <Button onClick={() => setIsAddingService(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Service
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {services.map((service) => (
              <Card key={service.id} className={!service.isActive ? 'opacity-60' : ''}>
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        {service.name}
                        {!service.isActive && (
                          <span className="text-xs font-normal text-muted-foreground bg-muted px-2 py-1 rounded">
                            Inactive
                          </span>
                        )}
                      </CardTitle>
                      <CardDescription className="mt-2">
                        {service.description || 'No description'}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <span>{service.duration} minutes</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <DollarSign className="h-4 w-4 text-muted-foreground" />
                      <span>{formatCurrency(service.price, service.currency)}</span>
                      {service.requiresPayment && (
                        <span className="text-xs text-muted-foreground">(Payment required)</span>
                      )}
                    </div>
                    {service.minNoticeHours && (
                      <div className="text-xs text-muted-foreground">
                        Minimum {service.minNoticeHours}h notice required
                      </div>
                    )}
                    {service.maxAdvanceBookingDays && (
                      <div className="text-xs text-muted-foreground">
                        Book up to {service.maxAdvanceBookingDays} days in advance
                      </div>
                    )}
                    <div className="flex gap-2 pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEdit(service)}
                      >
                        <Edit2 className="h-3 w-3 mr-1" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleActive(service)}
                      >
                        {service.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleDelete(service.id)}
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        Delete
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
