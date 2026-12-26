import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach auth token automatically when available
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('dharti_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Normalize API errors for consistent UI display
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.message ||
      (error.code === 'ECONNABORTED'
        ? 'Request timed out. Please check your connection.'
        : error.request
        ? `Unable to reach the backend server at ${API_BASE_URL}.`
        : error.message || 'An unexpected error occurred.');

    return Promise.reject({
      status: error.response?.status || null,
      message,
      raw: error,
    });
  }
);

/**
 * Endpoint registry for Dharti Agri Rentals.
 * No fake data is returned here — pages will connect to real backend routes.
 */
export const endpoints = {
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    me: '/auth/me',
  },
  dashboard: '/reports/dashboard',
  farmers: '/farmers',
  villages: '/villages',
  equipment: '/equipment',
  operators: '/operators',
  bookings: '/bookings',
  schedule: '/bookings/schedule',
  workTracking: '/work-tracking',
  toolRentals: '/tool-rentals',
  maintenance: '/maintenance',
  fuelRecords: '/fuel-records',
  invoices: '/billing',
  payments: '/payments',
  reports: '/reports',
  settings: '/settings',
};

export default api;
