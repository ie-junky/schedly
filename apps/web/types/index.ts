// Provider types
export interface Provider {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  businessName?: string;
  bio?: string;
  profileImage?: string;
  phone?: string;
  website?: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

// Service types
export interface Service {
  id: string;
  providerId: string;
  name: string;
  description?: string;
  durationMinutes: number;
  price: number;
  currency: string;
  bufferMinutes?: number;
  maxBookingsPerDay?: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// Availability types
export interface TimeSlot {
  startTime: string; // ISO 8601 format
  endTime: string; // ISO 8601 format
  available: boolean;
}

export interface AvailabilityRule {
  id: string;
  providerId: string;
  dayOfWeek: number; // 0 = Sunday, 6 = Saturday
  startTime: string; // HH:mm format
  endTime: string; // HH:mm format
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

// Booking/Appointment types
export interface Appointment {
  id: string;
  providerId: string;
  serviceId: string;
  clientId?: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  startTime: string; // ISO 8601 format
  endTime: string; // ISO 8601 format
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  notes?: string;
  price: number;
  currency: string;
  paymentStatus: 'pending' | 'paid' | 'refunded' | 'failed';
  paymentIntentId?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;

  // Relations (when populated)
  provider?: Provider;
  service?: Service;
}

// Booking creation payload
export interface CreateBookingPayload {
  providerId: string;
  serviceId: string;
  startTime: string;
  endTime: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  notes?: string;
  paymentMethodId?: string;
}

// Payment types
export interface PaymentIntent {
  id: string;
  clientSecret: string;
  amount: number;
  currency: string;
  status: string;
}

// API Response wrappers
export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface ApiError {
  message: string;
  statusCode: number;
  error?: string;
}

// Pagination
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Dashboard stats
export interface DashboardStats {
  todayAppointments: number;
  upcomingAppointments: number;
  totalRevenue: number;
  pendingBookings: number;
}
