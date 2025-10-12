import axios, { AxiosError } from 'axios';
import {
  Provider,
  Service,
  TimeSlot,
  Appointment,
  CreateBookingPayload,
  PaymentIntent,
  ApiError,
  DashboardStats,
} from '@/types';

// API client configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'https://schedly-api.whitelake.workers.dev';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// Add timezone header to all requests
apiClient.interceptors.request.use(
  (config) => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    config.headers['X-Timezone'] = timezone;
    return config;
  },
  (error) => Promise.reject(error),
);

// Handle API errors consistently and unwrap data
apiClient.interceptors.response.use(
  (response) => {
    // Unwrap { success: true, data: ... } responses
    if (response.data && typeof response.data === 'object' && 'data' in response.data) {
      response.data = response.data.data;
    }
    return response;
  },
  (error: AxiosError<ApiError>) => {
    const apiError: ApiError = {
      message: error.response?.data?.message || error.response?.data?.error || error.message || 'An unexpected error occurred',
      statusCode: error.response?.status || 500,
      error: error.response?.data?.error,
    };
    return Promise.reject(apiError);
  },
);

// API functions
export const api = {
  // Provider endpoints
  providers: {
    get: async (id: string): Promise<Provider> => {
      const response = await apiClient.get<Provider>(`/api/providers/${id}`);
      return response.data;
    },

    getServices: async (providerId: string): Promise<Service[]> => {
      const response = await apiClient.get<Service[]>(`/api/providers/${providerId}/services`);
      return response.data;
    },
  },

  // Service endpoints
  services: {
    get: async (id: string): Promise<Service> => {
      const response = await apiClient.get<Service>(`/api/services/${id}`);
      return response.data;
    },
  },

  // Availability endpoints
  availability: {
    getSlots: async (params: {
      providerId: string;
      serviceId: string;
      startDate: string;
      endDate: string;
      timezone?: string;
    }): Promise<TimeSlot[]> => {
      const response = await apiClient.get<TimeSlot[]>(`/api/availability/${params.providerId}`, {
        params: {
          serviceId: params.serviceId,
          startDate: params.startDate,
          endDate: params.endDate,
          timezone: params.timezone,
        },
      });
      return response.data;
    },
  },

  // Booking endpoints
  bookings: {
    create: async (payload: CreateBookingPayload): Promise<Appointment> => {
      const response = await apiClient.post<Appointment>('/api/bookings', payload);
      return response.data;
    },

    get: async (id: string): Promise<Appointment> => {
      const response = await apiClient.get<Appointment>(`/api/bookings/${id}`);
      return response.data;
    },

    list: async (params?: {
      status?: string;
      startDate?: string;
      endDate?: string;
      providerId?: string;
    }): Promise<Appointment[]> => {
      const response = await apiClient.get<Appointment[]>('/api/bookings', { params });
      return response.data;
    },

    cancel: async (id: string, reason?: string): Promise<Appointment> => {
      const response = await apiClient.post<Appointment>(`/api/bookings/${id}/cancel`, { reason });
      return response.data;
    },
  },

  // Payment endpoints
  payments: {
    createIntent: async (data: {
      appointmentId: string;
      amount: number;
      currency: string;
    }): Promise<PaymentIntent> => {
      const response = await apiClient.post<PaymentIntent>('/api/payments/create-intent', data);
      return response.data;
    },

    confirm: async (paymentIntentId: string): Promise<{ success: boolean }> => {
      const response = await apiClient.post<{ success: boolean }>(
        `/api/payments/confirm/${paymentIntentId}`,
      );
      return response.data;
    },
  },

  // Dashboard endpoints (authenticated)
  dashboard: {
    getStats: async (): Promise<DashboardStats> => {
      const response = await apiClient.get<DashboardStats>('/api/dashboard/stats');
      return response.data;
    },

    getAppointments: async (params?: {
      startDate?: string;
      endDate?: string;
    }): Promise<Appointment[]> => {
      const response = await apiClient.get<Appointment[]>('/api/dashboard/appointments', { params });
      return response.data;
    },
  },
};

// Helper function to handle API errors in components
export function getErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return (error as ApiError).message;
  }
  return 'An unexpected error occurred';
}
