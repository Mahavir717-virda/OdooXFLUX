import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

const TOKEN_STORAGE_KEY = 'dharti_token';

/**
 * Token storage helper.
 * Uses sessionStorage so tokens clear when the browser tab closes.
 * For production, prefer HTTP-only Secure cookies when supported by the backend.
 */
export const tokenStorage = {
  get() {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      if (token) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      }
    } catch {
      // Ignore storage quota/privacy errors
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  },
};

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

// Attach JWT automatically when present
api.interceptors.request.use(
  (config) => {
    const token = tokenStorage.get();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Normalize API errors cleanly without logging passwords or tokens
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status || null;
    const isAuthRoute = error.config?.url?.includes('/auth/login');
    const isMockToken = tokenStorage.get() === 'mock-demo-token';

    if (status === 401 && !isAuthRoute && !isMockToken && unauthorizedHandler) {
      unauthorizedHandler();
    }

    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      (error.code === 'ECONNABORTED'
        ? 'Request timed out. Please check your connection and try again.'
        : error.request
        ? `Unable to reach the backend server at ${API_BASE_URL}.`
        : error.message || 'An unexpected error occurred.');

    return Promise.reject({ status, message });
  }
);

/**
 * Unwrap common backend response envelopes: { data }, { success, data }, or raw JSON.
 */
export function unwrapData(response) {
  const body = response?.data;
  if (body && typeof body === 'object' && 'data' in body) {
    return body.data;
  }
  return body;
}

export function unwrapList(response) {
  const payload = unwrapData(response);
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.items)) return payload.items;
  if (payload && Array.isArray(payload.rows)) return payload.rows;
  return [];
}

/**
 * Central endpoint registry for Dharti Agri Rentals.
 */
export const endpoints = {
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    me: '/auth/me',
    logout: '/auth/logout',
    forgotPassword: '/auth/forgot-password',
    verifyResetCode: '/auth/verify-reset-code',
    resetPassword: '/auth/reset-password',
  },
  dashboard: '/reports/dashboard',
  farmers: '/farmers',
  groups: '/groups',
  fields: '/fields',
  villages: '/villages',
  equipment: '/equipment',
  operators: '/operators',
  bookings: '/bookings',
  scheduling: '/scheduling',
  schedule: '/scheduling/assignments',
  availability: '/scheduling/availability/equipment',
  operatorAvailability: '/scheduling/availability/operators',
  travelTimes: '/scheduling/travel-times',
  rainfall: '/scheduling/rainfall',
  rainfallSummary: '/scheduling/rainfall/summary',
  workTracking: '/work',
  toolRentals: '/tool-rentals',
  maintenance: '/maintenance',
  spareParts: '/maintenance/parts',
  fuelRecords: '/fuel',
  invoices: '/billing',
  dues: '/billing/dues',
  reminders: '/billing/reminders',
  payments: '/payments',
  wages: '/payments/wages',
  subsidies: '/payments/subsidies',
  reports: '/reports',
  notifications: '/notifications',
  settings: '/settings',
  ai: '/ai/chat',
};

export default api;
