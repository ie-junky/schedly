'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar, Loader2, Save, ArrowLeft, Video, CreditCard, Building } from 'lucide-react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://schedly-api.whitelake.workers.dev';

interface Provider {
  id: string;
  displayName: string;
  bio: string | null;
  profileImageUrl: string | null;
  websiteUrl: string | null;
  businessAddress: string | null;
  zoomIntegrationEnabled: boolean;
  teamsIntegrationEnabled: boolean;
  stripeConnected: boolean;
  sageIntegrationEnabled: boolean;
}

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    displayName: '',
    bio: '',
    websiteUrl: '',
    businessAddress: '',
  });

  useEffect(() => {
    checkAuthAndLoadProvider();
  }, []);

  const checkAuthAndLoadProvider = async () => {
    const token = localStorage.getItem('accessToken');
    const storedUser = localStorage.getItem('user');

    if (!token || !storedUser) {
      router.push('/login');
      return;
    }

    try {
      setUser(JSON.parse(storedUser));

      // Fetch provider profile
      const response = await fetch(`${API_URL}/api/providers/me`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setProvider(data);
        setFormData({
          displayName: data.displayName || '',
          bio: data.bio || '',
          websiteUrl: data.websiteUrl || '',
          businessAddress: data.businessAddress || '',
        });
      }

      setIsLoading(false);
    } catch (err) {
      console.error('Provider error:', err);
      setError('Failed to load provider profile');
      setIsLoading(false);
    }
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setIsSaving(true);

    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/providers/me`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          displayName: formData.displayName,
          bio: formData.bio || null,
          websiteUrl: formData.websiteUrl || null,
          businessAddress: formData.businessAddress || null,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update profile');
      }

      setSuccessMessage('Profile updated successfully!');
      await checkAuthAndLoadProvider();
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConnectIntegration = async (integration: 'zoom' | 'teams' | 'stripe' | 'sage') => {
    setError(`${integration.charAt(0).toUpperCase() + integration.slice(1)} integration coming soon!`);
    // TODO: Implement OAuth flows for each integration
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading settings...</p>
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
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Settings</h1>
          <p className="text-muted-foreground">
            Manage your profile and integrations
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg text-green-800">
            {successMessage}
          </div>
        )}

        {/* Profile Settings */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Profile Information</CardTitle>
            <CardDescription>
              Update your public profile that clients will see
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileUpdate} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="displayName">Display Name *</Label>
                <Input
                  id="displayName"
                  required
                  value={formData.displayName}
                  onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                  placeholder="Your professional name"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="bio">Bio</Label>
                <Textarea
                  id="bio"
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  placeholder="Tell clients about yourself and your services..."
                  rows={4}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="websiteUrl">Website URL</Label>
                <Input
                  id="websiteUrl"
                  type="url"
                  value={formData.websiteUrl}
                  onChange={(e) => setFormData({ ...formData, websiteUrl: e.target.value })}
                  placeholder="https://yourwebsite.com"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="businessAddress">Business Address</Label>
                <Input
                  id="businessAddress"
                  value={formData.businessAddress}
                  onChange={(e) => setFormData({ ...formData, businessAddress: e.target.value })}
                  placeholder="123 Main St, City, State 12345"
                />
              </div>

              <Button type="submit" disabled={isSaving}>
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save Profile
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Booking Link */}
        {provider && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>Your Booking Link</CardTitle>
              <CardDescription>
                Share this link with clients so they can book appointments
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`https://schedly-web.pages.dev/book/${provider.id}`}
                  className="flex-1 px-3 py-2 border rounded-md bg-muted"
                />
                <Button
                  onClick={() => {
                    navigator.clipboard.writeText(`https://schedly-web.pages.dev/book/${provider.id}`);
                    setSuccessMessage('Link copied to clipboard!');
                    setTimeout(() => setSuccessMessage(null), 3000);
                  }}
                >
                  Copy Link
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Integrations */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Integrations</CardTitle>
            <CardDescription>
              Connect external services to enhance your booking experience
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Zoom */}
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                  <Video className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-semibold">Zoom</h3>
                  <p className="text-sm text-muted-foreground">
                    Automatically create Zoom meetings for appointments
                  </p>
                </div>
              </div>
              <Button
                variant={provider?.zoomIntegrationEnabled ? 'outline' : 'default'}
                onClick={() => handleConnectIntegration('zoom')}
              >
                {provider?.zoomIntegrationEnabled ? 'Connected' : 'Connect'}
              </Button>
            </div>

            {/* Microsoft Teams */}
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-purple-100 flex items-center justify-center">
                  <Video className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <h3 className="font-semibold">Microsoft Teams</h3>
                  <p className="text-sm text-muted-foreground">
                    Automatically create Teams meetings for appointments
                  </p>
                </div>
              </div>
              <Button
                variant={provider?.teamsIntegrationEnabled ? 'outline' : 'default'}
                onClick={() => handleConnectIntegration('teams')}
              >
                {provider?.teamsIntegrationEnabled ? 'Connected' : 'Connect'}
              </Button>
            </div>

            {/* Stripe */}
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center">
                  <CreditCard className="h-5 w-5 text-indigo-600" />
                </div>
                <div>
                  <h3 className="font-semibold">Stripe</h3>
                  <p className="text-sm text-muted-foreground">
                    Accept payments online for your services
                  </p>
                </div>
              </div>
              <Button
                variant={provider?.stripeConnected ? 'outline' : 'default'}
                onClick={() => handleConnectIntegration('stripe')}
              >
                {provider?.stripeConnected ? 'Connected' : 'Connect'}
              </Button>
            </div>

            {/* Sage/Knyt.io */}
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                  <Building className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <h3 className="font-semibold">Sage Accounting</h3>
                  <p className="text-sm text-muted-foreground">
                    Sync invoices and payments with Sage via Knyt.io
                  </p>
                </div>
              </div>
              <Button
                variant={provider?.sageIntegrationEnabled ? 'outline' : 'default'}
                onClick={() => handleConnectIntegration('sage')}
              >
                {provider?.sageIntegrationEnabled ? 'Connected' : 'Connect'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Account Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Account Settings</CardTitle>
            <CardDescription>
              Manage your account preferences
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                value={user?.email || ''}
                disabled
                className="bg-muted"
              />
              <p className="text-xs text-muted-foreground">
                Contact support to change your email address
              </p>
            </div>

            <div className="space-y-2">
              <Label>User ID</Label>
              <Input
                value={user?.id || ''}
                disabled
                className="bg-muted"
              />
            </div>

            <div className="pt-4">
              <Button
                variant="destructive"
                onClick={() => {
                  if (confirm('Are you sure you want to log out?')) {
                    localStorage.removeItem('accessToken');
                    localStorage.removeItem('refreshToken');
                    localStorage.removeItem('user');
                    router.push('/login');
                  }
                }}
              >
                Log Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
