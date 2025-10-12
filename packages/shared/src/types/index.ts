import { z } from 'zod';

// ============================================
// Enums
// ============================================

export enum AppointmentStatus {
  SCHEDULED = 'SCHEDULED',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
  NO_SHOW = 'NO_SHOW',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
  CANCELLED = 'CANCELLED',
}

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  PROVIDER = 'provider',
  CLIENT = 'client',
}

// ============================================
// Core Types
// ============================================

export interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  timezone: string;
  locale: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Provider {
  id: string;
  userId: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  isActive: boolean;
  settings: Record<string, any>;
  user?: User;
  createdAt: Date;
  updatedAt: Date;
}

export interface Service {
  id: string;
  name: string;
  description?: string;
  durationMinutes: number;
  price: number;
  currency: string;
  requiresPayment: boolean;
  maxAdvanceDays: number;
  minAdvanceHours: number;
  cancellationHours: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Appointment {
  id: string;
  providerId: string;
  clientId: string;
  serviceId: string;
  status: AppointmentStatus;
  startTime: Date;
  endTime: Date;
  timezone: string;
  notes?: string;
  internalNotes?: string;
  cancellationReason?: string;
  cancelledAt?: Date;
  cancelledBy?: string;
  provider?: Provider;
  client?: User;
  service?: Service;
  payment?: Payment;
  createdAt: Date;
  updatedAt: Date;
}

export interface AvailabilityRule {
  id: string;
  providerId: string;
  dayOfWeek: number; // 0-6 (Sunday-Saturday)
  startTime: string; // "09:00"
  endTime: string; // "17:00"
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Payment {
  id: string;
  appointmentId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  stripePaymentIntentId?: string;
  stripeCustomerId?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface TimeSlot {
  startTime: Date | string;
  endTime: Date | string;
  available: boolean;
}

// ============================================
// API Request/Response Types
// ============================================

// Auth
export const RegisterRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  phone: z.string().optional(),
});

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

// Booking
export const CreateBookingRequestSchema = z.object({
  providerId: z.string(),
  serviceId: z.string(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  notes: z.string().optional(),
  paymentMethodId: z.string().optional(),
});

export type CreateBookingRequest = z.infer<typeof CreateBookingRequestSchema>;

export const CancelBookingRequestSchema = z.object({
  reason: z.string().optional(),
});

export type CancelBookingRequest = z.infer<typeof CancelBookingRequestSchema>;

// Availability
export const GetAvailabilityRequestSchema = z.object({
  providerId: z.string(),
  serviceId: z.string(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  timezone: z.string().optional(),
});

export type GetAvailabilityRequest = z.infer<typeof GetAvailabilityRequestSchema>;

// Service
export const CreateServiceRequestSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  durationMinutes: z.number().int().min(5).max(480),
  price: z.number().min(0),
  currency: z.string().length(3).default('USD'),
  requiresPayment: z.boolean().default(false),
  maxAdvanceDays: z.number().int().min(1).default(60),
  minAdvanceHours: z.number().int().min(0).default(24),
  cancellationHours: z.number().int().min(0).default(24),
  bufferBeforeMinutes: z.number().int().min(0).default(0),
  bufferAfterMinutes: z.number().int().min(0).default(0),
});

export type CreateServiceRequest = z.infer<typeof CreateServiceRequestSchema>;

export const UpdateServiceRequestSchema = CreateServiceRequestSchema.partial();

export type UpdateServiceRequest = z.infer<typeof UpdateServiceRequestSchema>;

// Provider
export const UpdateProviderRequestSchema = z.object({
  displayName: z.string().min(1).max(255).optional(),
  bio: z.string().optional(),
  avatarUrl: z.string().url().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateProviderRequest = z.infer<typeof UpdateProviderRequestSchema>;

// Availability Rules
export const UpdateAvailabilityRulesRequestSchema = z.object({
  rules: z.array(z.object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    isActive: z.boolean().default(true),
  })),
});

export type UpdateAvailabilityRulesRequest = z.infer<typeof UpdateAvailabilityRulesRequestSchema>;

// ============================================
// API Response Types
// ============================================

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T = any> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken?: string;
}

export interface BookingResponse {
  appointment: Appointment;
  paymentClientSecret?: string;
}

export interface AvailabilityResponse {
  slots: TimeSlot[];
  timezone: string;
}