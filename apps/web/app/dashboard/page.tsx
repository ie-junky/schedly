'use client';

import { useState } from 'react';
import { api, getErrorMessage } from '@/lib/api';
import { Appointment, DashboardStats } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar, Clock, DollarSign, Loader2, User, AlertCircle } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { formatCurrency } from '@/lib/utils';

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>('Unauthorized');

  // Commenting out API calls for now - authentication not yet implemented
  // Note: Once auth is implemented, uncomment the useEffect below
  // useEffect(() => {
  //   async function loadDashboard() {
  //     try {
  //       setIsLoading(true);
  //       setError(null);
  //       const today = new Date();
  //       const nextWeek = addDays(today, 7);
  //       const [statsData, appointmentsData] = await Promise.all([
  //         api.dashboard.getStats(),
  //         api.dashboard.getAppointments({
  //           startDate: format(today, 'yyyy-MM-dd'),
  //           endDate: format(nextWeek, 'yyyy-MM-dd'),
  //         }),
  //       ]);
  //       setStats(statsData);
  //       setAppointments(appointmentsData);
  //     } catch (err: any) {
  //       if (err?.statusCode === 401 || err?.message?.toLowerCase().includes('unauthorized')) {
  //         setError('Unauthorized');
  //       } else {
  //         setError(getErrorMessage(err));
  //       }
  //     } finally {
  //       setIsLoading(false);
  //     }
  //   }
  //   loadDashboard();
  // }, []);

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

  if (error) {
    const isAuthError = error.toLowerCase().includes('unauthorized') ||
                        error.toLowerCase().includes('401');

    if (isAuthError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background p-4">
          <Card className="max-w-md w-full">
            <CardContent className="pt-6">
              <div className="text-center">
                <User className="h-12 w-12 text-primary mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">
                  Login Required
                </h2>
                <p className="text-muted-foreground mb-4">
                  Please log in to access your provider dashboard.
                </p>
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    This is a demo dashboard. Authentication is not yet implemented.
                  </p>
                  <p className="text-sm text-muted-foreground">
                    To use the booking system, visit <code className="bg-muted px-2 py-1 rounded">/book/[provider-id]</code>
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6">
            <div className="text-center">
              <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-destructive mb-2">
                Error Loading Dashboard
              </h2>
              <p className="text-muted-foreground mb-4">{error}</p>
              <Button onClick={() => window.location.reload()}>
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Group appointments by date
  const appointmentsByDate = appointments.reduce((acc, appointment) => {
    const date = format(parseISO(appointment.startTime), 'yyyy-MM-dd');
    if (!acc[date]) {
      acc[date] = [];
    }
    acc[date].push(appointment);
    return acc;
  }, {} as Record<string, Appointment[]>);

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">
            Manage your appointments and view your schedule
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Grid */}
        {stats && (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Today's Appointments
                </CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.todayAppointments}</div>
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
                <div className="text-2xl font-bold">{stats.upcomingAppointments}</div>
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
                  {formatCurrency(stats.totalRevenue)}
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
                <div className="text-2xl font-bold">{stats.pendingBookings}</div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Upcoming Appointments */}
        <Card>
          <CardHeader>
            <CardTitle>Upcoming Appointments</CardTitle>
            <CardDescription>
              Next 7 days of scheduled appointments
            </CardDescription>
          </CardHeader>
          <CardContent>
            {appointments.length === 0 ? (
              <div className="text-center py-12">
                <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">
                  No upcoming appointments
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {Object.entries(appointmentsByDate).map(([date, dateAppointments]) => (
                  <div key={date}>
                    <h3 className="font-semibold mb-3">
                      {format(parseISO(date), 'EEEE, MMMM d, yyyy')}
                    </h3>
                    <div className="space-y-3">
                      {dateAppointments.map((appointment) => (
                        <AppointmentCard
                          key={appointment.id}
                          appointment={appointment}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

interface AppointmentCardProps {
  appointment: Appointment;
}

function AppointmentCard({ appointment }: AppointmentCardProps) {
  const startTime = parseISO(appointment.startTime);
  const statusColors = {
    pending: 'bg-yellow-100 text-yellow-800',
    confirmed: 'bg-green-100 text-green-800',
    cancelled: 'bg-red-100 text-red-800',
    completed: 'bg-gray-100 text-gray-800',
  };

  return (
    <div className="flex items-center justify-between p-4 border rounded-lg hover:bg-accent/50 transition-colors">
      <div className="flex items-center gap-4 flex-1">
        <div className="text-center">
          <div className="text-2xl font-bold">{format(startTime, 'h:mm')}</div>
          <div className="text-xs text-muted-foreground">{format(startTime, 'a')}</div>
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <p className="font-semibold">{appointment.service?.name}</p>
            <span className={`px-2 py-0.5 text-xs rounded-full ${statusColors[appointment.status]}`}>
              {appointment.status}
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <User className="h-4 w-4" />
            <span>{appointment.clientName}</span>
            <span>•</span>
            <span>{appointment.clientEmail}</span>
          </div>
          {appointment.notes && (
            <p className="text-sm text-muted-foreground mt-1">
              Note: {appointment.notes}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {appointment.price > 0 && (
          <div className="text-right mr-4">
            <div className="font-semibold">
              {formatCurrency(appointment.price, appointment.currency)}
            </div>
            <div className="text-xs text-muted-foreground">
              {appointment.paymentStatus}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
