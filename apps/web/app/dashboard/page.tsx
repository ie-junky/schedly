'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar, Clock, DollarSign, Loader2, User, AlertCircle, Settings, Plus } from 'lucide-react';
import Link from 'next/link';
import { formatCurrency } from '@/lib/currency';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://schedly-api.whitelake.workers.dev';

interface DashboardStats {
  todayAppointments: number;
  upcomingAppointments: number;
  totalRevenue: number;
  pendingBookings: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [provider, setProvider] = useState<any>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const token = localStorage.getItem('accessToken');
    const storedUser = localStorage.getItem('user');

    if (!token || !storedUser) {
      router.push('/login');
      return;
    }

    try {
      setUser(JSON.parse(storedUser));
      
      // Fetch provider profile
      const providerResponse = await fetch(`${API_URL}/api/providers/me`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (providerResponse.ok) {
        const providerData = await providerResponse.json();
        setProvider(providerData);
      }

      // Fetch stats
      const statsResponse = await fetch(`${API_URL}/api/dashboard/stats`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (statsResponse.ok) {
        const statsData = await statsResponse.json();
        setStats(statsData);
      }

      setIsLoading(false);
    } catch (err) {
      console.error('Dashboard error:', err);
      setError('Failed to load dashboard');
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    router.push('/login');
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading dashboard...</p>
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
            <div className="flex items-center gap-2">
              <Calendar className="h-6 w-6 text-primary" />
              <span className="text-xl font-bold">Schedly</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-muted-foreground">
                {user?.email}
              </span>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/settings">
                  <Settings className="h-4 w-4 mr-2" />
                  Settings
                </Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                Logout
              </Button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">
            Welcome back, {user?.firstName || user?.email}!
          </h1>
          <p className="text-muted-foreground">
            Here's what's happening with your appointments today
          </p>
        </div>

        {/* Quick Actions */}
        <div className="grid md:grid-cols-3 gap-4 mb-8">
          <Button asChild className="h-24">
            <Link href="/services">
              <div className="flex flex-col items-center gap-2">
                <Plus className="h-6 w-6" />
                <span>Manage Services</span>
              </div>
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-24">
            <Link href="/availability">
              <div className="flex flex-col items-center gap-2">
                <Clock className="h-6 w-6" />
                <span>Set Availability</span>
              </div>
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-24">
            <Link href="/calendar">
              <div className="flex flex-col items-center gap-2">
                <Calendar className="h-6 w-6" />
                <span>View Calendar</span>
              </div>
            </Link>
          </Button>
        </div>

        {/* Stats Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Today's Appointments
              </CardTitle>
              <Calendar className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.todayAppointments || 0}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Upcoming
              </CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.upcomingAppointments || 0}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Total Revenue
              </CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                ${((stats?.totalRevenue || 0) / 100).toFixed(2)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Pending Bookings
              </CardTitle>
              <AlertCircle className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.pendingBookings || 0}</div>
            </CardContent>
          </Card>
        </div>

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
                    alert('Link copied to clipboard!');
                  }}
                >
                  Copy Link
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Getting Started */}
        <Card>
          <CardHeader>
            <CardTitle>Getting Started</CardTitle>
            <CardDescription>
              Complete these steps to start accepting bookings
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm">
                  1
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold mb-1">Add Your Services</h4>
                  <p className="text-sm text-muted-foreground mb-2">
                    Define what services you offer and their prices
                  </p>
                  <Button asChild size="sm">
                    <Link href="/services">Add Services</Link>
                  </Button>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm">
                  2
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold mb-1">Set Your Availability</h4>
                  <p className="text-sm text-muted-foreground mb-2">
                    Let clients know when you're available for appointments
                  </p>
                  <Button asChild size="sm">
                    <Link href="/availability">Set Schedule</Link>
                  </Button>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm">
                  3
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold mb-1">Share Your Link</h4>
                  <p className="text-sm text-muted-foreground mb-2">
                    Send your booking link to clients and start receiving appointments
                  </p>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/settings">Customize Profile</Link>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
