/**
 * Type definitions for the Schedly API
 */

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
// Database Models
// ============================================

export interface User {
  id: string;
  email: string;
  password_hash?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  timezone: string;
  locale: string;
  role: UserRole;
  email_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface Provider {
  id: string;
  user_id: string;
  display_name: string;
  bio?: string;
  avatar_url?: string;
  is_active: boolean;
  settings: Record<string, any>;
  stripe_account_id?: string;
  stripe_onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
  user?: User;
}

export interface Service {
  id: string;
  name: string;
  description?: string;
  duration_minutes: number;
  price: number;
  currency: string;
  requires_payment: boolean;
  max_advance_days: number;
  min_advance_hours: number;
  cancellation_hours: number;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProviderService {
  id: string;
  provider_id: string;
  service_id: string;
  custom_price?: number;
  custom_duration?: number;
  is_active: boolean;
  created_at: string;
  provider?: Provider;
  service?: Service;
}

export interface Appointment {
  id: string;
  provider_id: string;
  client_id: string;
  service_id: string;
  status: AppointmentStatus;
  start_time: string;
  end_time: string;
  timezone: string;
  notes?: string;
  internal_notes?: string;
  cancellation_reason?: string;
  cancelled_at?: string;
  cancelled_by?: string;
  version: number;
  created_at: string;
  updated_at: string;
  provider?: Provider;
  client?: User;
  service?: Service;
  payment?: Payment;
}

export interface AvailabilityRule {
  id: string;
  provider_id: string;
  day_of_week: number; // 0-6 (Sunday-Saturday)
  start_time: string; // "09:00"
  end_time: string; // "17:00"
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AvailabilityException {
  id: string;
  provider_id: string;
  exception_date: string;
  start_time?: string;
  end_time?: string;
  reason?: string;
  is_recurring: boolean;
  created_at: string;
}

export interface Payment {
  id: string;
  appointment_id: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  stripe_payment_intent_id?: string;
  stripe_customer_id?: string;
  stripe_charge_id?: string;
  refund_amount?: number;
  refund_reason?: string;
  refunded_at?: string;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  appointment_id?: string;
  type: 'email' | 'sms' | 'push';
  subject?: string;
  content: string;
  status: 'pending' | 'sent' | 'failed' | 'cancelled';
  sent_at?: string;
  error_message?: string;
  retry_count: number;
  scheduled_for?: string;
  created_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  refresh_token: string;
  expires_at: string;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  available: boolean;
}

// ============================================
// API Request Schemas
// ============================================

// Auth
export const RegisterRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  phone: z.string().optional(),
  role: z.enum(['client', 'provider']).default('client'),
  timezone: z.string().default('UTC'),
});

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const RefreshTokenRequestSchema = z.object({
  refreshToken: z.string(),
});

export type RefreshTokenRequest = z.infer<typeof RefreshTokenRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().email(),
});

export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z.object({
  token: z.string(),
  password: z.string().min(8),
});

export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

// Booking
export const CreateBookingRequestSchema = z.object({
  providerId: z.string(),
  serviceId: z.string(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  timezone: z.string().default('UTC'),
  notes: z.string().optional(),
  paymentMethodId: z.string().optional(),
});

export type CreateBookingRequest = z.infer<typeof CreateBookingRequestSchema>;

export const CancelBookingRequestSchema = z.object({
  reason: z.string().optional(),
});

export type CancelBookingRequest = z.infer<typeof CancelBookingRequestSchema>;

export const RescheduleBookingRequestSchema = z.object({
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  reason: z.string().optional(),
});

export type RescheduleBookingRequest = z.infer<typeof RescheduleBookingRequestSchema>;

// Availability
export const GetAvailabilityRequestSchema = z.object({
  serviceId: z.string(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  timezone: z.string().default('UTC'),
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
  settings: z.record(z.any()).optional(),
});

export type UpdateProviderRequest = z.infer<typeof UpdateProviderRequestSchema>;

export const UpdateProviderServiceRequestSchema = z.object({
  customPrice: z.number().min(0).optional(),
  customDuration: z.number().int().min(5).max(480).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateProviderServiceRequest = z.infer<typeof UpdateProviderServiceRequestSchema>;

// Availability Rules
export const AvailabilityRuleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
  isActive: z.boolean().default(true),
});

export const UpdateAvailabilityRulesRequestSchema = z.object({
  rules: z.array(AvailabilityRuleSchema),
});

export type UpdateAvailabilityRulesRequest = z.infer<typeof UpdateAvailabilityRulesRequestSchema>;

export const CreateAvailabilityExceptionRequestSchema = z.object({
  exceptionDate: z.string().datetime(),
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  reason: z.string().optional(),
  isRecurring: z.boolean().default(false),
});

export type CreateAvailabilityExceptionRequest = z.infer<typeof CreateAvailabilityExceptionRequestSchema>;

// Payment
export const CreatePaymentIntentRequestSchema = z.object({
  appointmentId: z.string(),
  paymentMethodId: z.string(),
});

export type CreatePaymentIntentRequest = z.infer<typeof CreatePaymentIntentRequestSchema>;

export const RefundPaymentRequestSchema = z.object({
  reason: z.string().optional(),
  amount: z.number().min(0).optional(), // Partial refund amount
});

export type RefundPaymentRequest = z.infer<typeof RefundPaymentRequestSchema>;

// User
export const UpdateUserRequestSchema = z.object({
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  phone: z.string().optional(),
  timezone: z.string().optional(),
  locale: z.string().optional(),
});

export type UpdateUserRequest = z.infer<typeof UpdateUserRequestSchema>;

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string().min(8),
});

export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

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
  refreshToken: string;
  expiresIn: number;
}

export interface BookingResponse {
  appointment: Appointment;
  paymentClientSecret?: string;
}

export interface AvailabilityResponse {
  slots: TimeSlot[];
  timezone: string;
  provider: Provider;
  service: Service;
}

// ============================================
// Utility Types
// ============================================

export interface JWTPayload {
  sub: string; // User ID
  email: string;
  role: UserRole;
  jti: string; // JWT ID for session tracking
  iat: number;
  exp: number;
}

export interface CacheEntry<T = any> {
  data: T;
  expiresAt: number;
  etag?: string;
}

export interface QueueMessage {
  type: string;
  payload: any;
  retryCount?: number;
  scheduledFor?: string;
}

export interface RateLimitInfo {
  key: string;
  count: number;
  resetAt: number;
  limit: number;
}