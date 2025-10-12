import axios, { AxiosError } from 'axios';
import { createBrowserClient } from '@supabase/ssr';

// Create Supabase client
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

// Create API client
export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
apiClient.interceptors.request.use(
  async (config) => {
    // Get the session from Supabase
    const { data: { session } } = await supabase.auth.getSession();

    if (session?.access_token) {
      config.headers.Authorization = `Bearer ${session.access_token}`;
    }

    // Add timezone header for availability calculations
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    config.headers['x-timezone'] = timezone;

    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Handle responses and errors
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Token expired or invalid, try to refresh
      const { data: { session }, error: refreshError } = await supabase.auth.refreshSession();

      if (!refreshError && session) {
        // Retry the original request with new token
        if (error.config) {
          error.config.headers.Authorization = `Bearer ${session.access_token}`;
          return apiClient.request(error.config);
        }
      } else {
        // Redirect to login
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  },
);

// API functions for different resources
export const api = {
  // Auth
  auth: {
    register: (data: { email: string; password: string; firstName?: string; lastName?: string }) =>
      apiClient.post('/auth/register', data),
    login: (data: { email: string; password: string }) =>
      apiClient.post('/auth/login', data),
    logout: () => apiClient.post('/auth/logout'),
    me: () => apiClient.get('/auth/me'),
  },

  // Providers
  providers: {
    list: () => apiClient.get('/providers'),
    get: (id: string) => apiClient.get(`/providers/${id}`),
    update: (id: string, data: any) => apiClient.patch(`/providers/${id}`, data),
  },

  // Services
  services: {
    list: (providerId?: string) =>
      apiClient.get('/services', { params: { providerId } }),
    get: (id: string) => apiClient.get(`/services/${id}`),
    create: (data: any) => apiClient.post('/services', data),
    update: (id: string, data: any) => apiClient.patch(`/services/${id}`, data),
    delete: (id: string) => apiClient.delete(`/services/${id}`),
  },

  // Availability
  availability: {
    getSlots: (params: {
      providerId: string;
      serviceId: string;
      startDate: string;
      endDate: string;
    }) => apiClient.get('/availability/slots', { params }),

    getRules: (providerId: string) =>
      apiClient.get(`/availability/rules/${providerId}`),

    updateRules: (providerId: string, rules: any[]) =>
      apiClient.put(`/availability/rules/${providerId}`, { rules }),
  },

  // Bookings
  bookings: {
    create: (data: {
      providerId: string;
      serviceId: string;
      startTime: string;
      endTime: string;
      notes?: string;
      paymentMethodId?: string;
    }) => apiClient.post('/bookings', data),

    list: (params?: {
      status?: string;
      startDate?: string;
      endDate?: string;
      providerId?: string;
      clientId?: string;
    }) => apiClient.get('/bookings', { params }),

    get: (id: string) => apiClient.get(`/bookings/${id}`),

    cancel: (id: string, reason?: string) =>
      apiClient.post(`/bookings/${id}/cancel`, { reason }),

    confirm: (id: string) =>
      apiClient.post(`/bookings/${id}/confirm`),
  },

  // Payments
  payments: {
    createPaymentIntent: (data: {
      appointmentId: string;
      amount: number;
      currency: string;
    }) => apiClient.post('/payments/create-intent', data),

    confirmPayment: (paymentIntentId: string) =>
      apiClient.post(`/payments/confirm/${paymentIntentId}`),
  },
};

export type ApiError = {
  message: string;
  statusCode: number;
  error?: string;
};