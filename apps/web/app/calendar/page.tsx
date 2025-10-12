'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar as CalendarIcon, Loader2, Clock, User, DollarSign, Video, MapPin, ArrowLeft, ChevronLeft, ChevronRight, List, Grid } from 'lucide-react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://schedly-api.whitelake.workers.dev';

interface Appointment {
  id: string;
  startTime: string;
  endTime: string;
  status: string;
  meetingType: string | null;
  meetingUrl: string | null;
  location: string | null;
  notes: string | null;
  service: {
    name: string;
    price: number;
    currency: string;
  };
  client: {
    firstName: string;
    lastName: string;
    email: string;
  };
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  confirmed: 'bg-green-100 text-green-800 border-green-200',
  cancelled: 'bg-red-100 text-red-800 border-red-200',
  completed: 'bg-blue-100 text-blue-800 border-blue-200',
  scheduled: 'bg-purple-100 text-purple-800 border-purple-200',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  completed: 'Completed',
  scheduled: 'Scheduled',
};

type ViewMode = 'week' | 'month' | 'agenda';

export default function CalendarPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<ViewMode>('week');

  useEffect(() => {
    checkAuthAndLoadAppointments();
  }, [selectedDate, viewMode]);

  const checkAuthAndLoadAppointments = async () => {
    const token = localStorage.getItem('accessToken');
    const storedUser = localStorage.getItem('user');

    if (!token || !storedUser) {
      router.push('/login');
      return;
    }

    try {
      setUser(JSON.parse(storedUser));

      // Fetch appointments for the selected date range
      const { startDate, endDate } = getDateRange();

      const response = await fetch(
        `${API_URL}/api/appointments?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        setAppointments(data.data || []);
      }

      setIsLoading(false);
    } catch (err) {
      console.error('Appointments error:', err);
      setError('Failed to load appointments');
      setIsLoading(false);
    }
  };

  const getDateRange = () => {
    if (viewMode === 'week') {
      return {
        startDate: getStartOfWeek(selectedDate),
        endDate: getEndOfWeek(selectedDate)
      };
    } else if (viewMode === 'month') {
      return {
        startDate: getStartOfMonth(selectedDate),
        endDate: getEndOfMonth(selectedDate)
      };
    } else {
      // Agenda: show next 30 days
      const start = new Date();
      const end = new Date();
      end.setDate(end.getDate() + 30);
      return { startDate: start, endDate: end };
    }
  };

  const getStartOfWeek = (date: Date): Date => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day;
    return new Date(d.setDate(diff));
  };

  const getEndOfWeek = (date: Date): Date => {
    const start = getStartOfWeek(date);
    return new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  };

  const getStartOfMonth = (date: Date): Date => {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  };

  const getEndOfMonth = (date: Date): Date => {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0);
  };

  const navigate = (direction: 'prev' | 'next') => {
    const newDate = new Date(selectedDate);
    if (viewMode === 'week') {
      newDate.setDate(newDate.getDate() + (direction === 'next' ? 7 : -7));
    } else if (viewMode === 'month') {
      newDate.setMonth(newDate.getMonth() + (direction === 'next' ? 1 : -1));
    }
    setSelectedDate(newDate);
  };

  const navigateToToday = () => {
    setSelectedDate(new Date());
  };

  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatTime = (dateString: string): string => {
    return new Date(dateString).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const getWeekDays = (): Date[] => {
    const start = getStartOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      return date;
    });
  };

  const getMonthDays = (): Date[] => {
    const start = getStartOfMonth(selectedDate);
    const end = getEndOfMonth(selectedDate);
    const days: Date[] = [];

    // Add days from previous month to fill first week
    const firstDayOfWeek = start.getDay();
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const date = new Date(start);
      date.setDate(date.getDate() - (i + 1));
      days.push(date);
    }

    // Add all days in current month
    const daysInMonth = end.getDate();
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), i));
    }

    // Add days from next month to complete last week
    const lastDayOfWeek = end.getDay();
    for (let i = 1; i < 7 - lastDayOfWeek; i++) {
      const date = new Date(end);
      date.setDate(date.getDate() + i);
      days.push(date);
    }

    return days;
  };

  const getAppointmentsForDate = (date: Date): Appointment[] => {
    const dateStr = date.toISOString().split('T')[0];
    return appointments.filter((apt) => {
      const aptDate = new Date(apt.startTime).toISOString().split('T')[0];
      return aptDate === dateStr;
    });
  };

  const handleStatusChange = async (appointmentId: string, newStatus: string) => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      router.push('/login');
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/appointments/${appointmentId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update appointment');
      }

      // Reload appointments
      await checkAuthAndLoadAppointments();
    } catch (err: any) {
      setError(err.message || 'Failed to update appointment');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-primary/5 to-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading calendar...</p>
        </div>
      </div>
    );
  }

  const isToday = (date: Date) => {
    const today = new Date();
    return date.toDateString() === today.toDateString();
  };

  const isCurrentMonth = (date: Date) => {
    return date.getMonth() === selectedDate.getMonth();
  };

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
              <CalendarIcon className="h-6 w-6 text-primary" />
              <span className="text-xl font-bold">Schedly</span>
            </div>
            <span className="text-sm text-muted-foreground">{user?.email}</span>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold mb-2">Calendar</h1>
            <p className="text-muted-foreground">
              View and manage your appointments
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant={viewMode === 'week' ? 'default' : 'outline'}
              onClick={() => setViewMode('week')}
              size="sm"
            >
              <Grid className="h-4 w-4 mr-2" />
              Week
            </Button>
            <Button
              variant={viewMode === 'month' ? 'default' : 'outline'}
              onClick={() => setViewMode('month')}
              size="sm"
            >
              <CalendarIcon className="h-4 w-4 mr-2" />
              Month
            </Button>
            <Button
              variant={viewMode === 'agenda' ? 'default' : 'outline'}
              onClick={() => setViewMode('agenda')}
              size="sm"
            >
              <List className="h-4 w-4 mr-2" />
              Agenda
            </Button>
            <Button variant="outline" onClick={navigateToToday} size="sm">
              Today
            </Button>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive">
            {error}
          </div>
        )}

        {/* Date Navigator */}
        {viewMode !== 'agenda' && (
          <Card className="mb-6">
            <CardHeader>
              <div className="flex justify-between items-center">
                <Button variant="ghost" size="icon" onClick={() => navigate('prev')}>
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <CardTitle>
                  {viewMode === 'month'
                    ? selectedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
                    : `${getWeekDays()[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${getWeekDays()[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                  }
                </CardTitle>
                <Button variant="ghost" size="icon" onClick={() => navigate('next')}>
                  <ChevronRight className="h-5 w-5" />
                </Button>
              </div>
            </CardHeader>
          </Card>
        )}

        {/* Week View */}
        {viewMode === 'week' && (
          <div className="grid grid-cols-7 gap-4">
            {getWeekDays().map((date, index) => {
              const dayAppointments = getAppointmentsForDate(date);
              const today = isToday(date);

              return (
                <div key={index} className="min-h-[400px]">
                  <Card className={today ? 'border-primary' : ''}>
                    <CardHeader className="pb-3">
                      <CardTitle className={`text-center text-sm ${today ? 'text-primary' : ''}`}>
                        {date.toLocaleDateString('en-US', { weekday: 'short' })}
                      </CardTitle>
                      <div className={`text-center text-2xl font-bold ${today ? 'text-primary' : ''}`}>
                        {date.getDate()}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {dayAppointments.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-4">
                          No appointments
                        </p>
                      ) : (
                        dayAppointments.map((apt) => (
                          <div
                            key={apt.id}
                            className={`p-2 rounded-md border text-xs space-y-1 ${
                              STATUS_COLORS[apt.status] || 'bg-gray-100'
                            }`}
                          >
                            <div className="font-semibold">
                              {formatTime(apt.startTime)}
                            </div>
                            <div className="truncate">{apt.service.name}</div>
                            <div className="truncate text-xs opacity-80">
                              {apt.client.firstName} {apt.client.lastName}
                            </div>
                            <div className="flex gap-1 flex-wrap mt-2">
                              {apt.status === 'pending' && (
                                <Button
                                  size="sm"
                                  className="h-5 text-xs px-2"
                                  onClick={() => handleStatusChange(apt.id, 'confirmed')}
                                >
                                  Confirm
                                </Button>
                              )}
                              {apt.status === 'confirmed' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-5 text-xs px-2"
                                  onClick={() => handleStatusChange(apt.id, 'completed')}
                                >
                                  Complete
                                </Button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>
              );
            })}
          </div>
        )}

        {/* Month View */}
        {viewMode === 'month' && (
          <Card>
            <CardContent className="p-4">
              <div className="grid grid-cols-7 gap-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                  <div key={day} className="text-center font-semibold text-sm text-muted-foreground py-2">
                    {day}
                  </div>
                ))}
                {getMonthDays().map((date, index) => {
                  const dayAppointments = getAppointmentsForDate(date);
                  const today = isToday(date);
                  const currentMonth = isCurrentMonth(date);

                  return (
                    <div
                      key={index}
                      className={`min-h-[100px] p-2 border rounded ${
                        today ? 'bg-primary/5 border-primary' : ''
                      } ${!currentMonth ? 'opacity-40' : ''}`}
                    >
                      <div className={`text-sm font-semibold mb-1 ${today ? 'text-primary' : ''}`}>
                        {date.getDate()}
                      </div>
                      <div className="space-y-1">
                        {dayAppointments.slice(0, 3).map((apt) => (
                          <div
                            key={apt.id}
                            className={`text-xs p-1 rounded truncate ${
                              STATUS_COLORS[apt.status] || 'bg-gray-100'
                            }`}
                          >
                            {formatTime(apt.startTime)} - {apt.service.name}
                          </div>
                        ))}
                        {dayAppointments.length > 3 && (
                          <div className="text-xs text-muted-foreground">
                            +{dayAppointments.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Agenda View */}
        {viewMode === 'agenda' && (
          <Card>
            <CardHeader>
              <CardTitle>Upcoming Appointments</CardTitle>
              <CardDescription>All appointments in the next 30 days</CardDescription>
            </CardHeader>
            <CardContent>
              {appointments.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No appointments scheduled
                </p>
              ) : (
                <div className="space-y-4">
                  {appointments.map((apt) => (
                    <div key={apt.id} className="border rounded-lg p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-semibold">{apt.service.name}</h3>
                          <p className="text-sm text-muted-foreground">
                            {formatDate(apt.startTime)} at {formatTime(apt.startTime)}
                          </p>
                        </div>
                        <span
                          className={`text-xs px-2 py-1 rounded border ${
                            STATUS_COLORS[apt.status]
                          }`}
                        >
                          {STATUS_LABELS[apt.status]}
                        </span>
                      </div>

                      <div className="space-y-2 text-sm">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span>
                            {apt.client.firstName} {apt.client.lastName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-muted-foreground" />
                          <span>
                            {formatTime(apt.startTime)} - {formatTime(apt.endTime)}
                          </span>
                        </div>
                        {apt.meetingType && (
                          <div className="flex items-center gap-2">
                            <Video className="h-4 w-4 text-muted-foreground" />
                            <span className="capitalize">{apt.meetingType}</span>
                            {apt.meetingUrl && (
                              <a
                                href={apt.meetingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline"
                              >
                                Join
                              </a>
                            )}
                          </div>
                        )}
                        {apt.location && (
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-muted-foreground" />
                            <span>{apt.location}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <DollarSign className="h-4 w-4 text-muted-foreground" />
                          <span>
                            ${(apt.service.price / 100).toFixed(2)} {apt.service.currency}
                          </span>
                        </div>
                      </div>

                      {apt.notes && (
                        <div className="text-sm">
                          <strong>Notes:</strong> {apt.notes}
                        </div>
                      )}

                      <div className="flex gap-2">
                        {apt.status === 'pending' && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => handleStatusChange(apt.id, 'confirmed')}
                            >
                              Confirm
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleStatusChange(apt.id, 'cancelled')}
                            >
                              Cancel
                            </Button>
                          </>
                        )}
                        {apt.status === 'confirmed' && (
                          <>
                            <Button
                              size="sm"
                              onClick={() => handleStatusChange(apt.id, 'completed')}
                            >
                              Mark Complete
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleStatusChange(apt.id, 'cancelled')}
                            >
                              Cancel
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
