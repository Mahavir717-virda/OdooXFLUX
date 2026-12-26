import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const TOKEN_STORAGE_KEY = 'dharti_token';

/**
 * Token storage helper.
 * Uses sessionStorage so tokens clear when the browser tab closes.
 * Note: For maximum production security, backend HTTP-only Secure cookies
 * should be preferred when supported by the backend server.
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

// Normalize API errors cleanly without logging sensitive payloads or tokens
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status || null;
    const isAuthRoute = error.config?.url?.includes('/auth/login');

    if (status === 401 && !isAuthRoute && unauthorizedHandler) {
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
 * Unwrap common API envelopes: { data: ... }, { success, data: ... }, or raw payloads.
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
 * Endpoint registry for Dharti Agri Rentals.
 */
export const endpoints = {
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    me: '/auth/me',
    logout: '/auth/logout',
    forgotPassword: '/auth/forgot-password',
  },
  dashboard: '/reports/dashboard',
  farmers: '/farmers',
  villages: '/villages',
  equipment: '/equipment',
  operators: '/operators',
  bookings: '/bookings',
  fields: '/fields',
  schedule: '/bookings/schedule',
  availability: '/bookings/availability',
  conflicts: '/bookings/conflicts',
  rainfall: '/rainfall',
  workTracking: '/work-tracking',
  toolRentals: '/tool-rentals',
  tools: '/tools',
  maintenance: '/maintenance',
  spareParts: '/spare-parts',
  fuelRecords: '/fuel-records',
  invoices: '/billing',
  payments: '/payments',
  wages: '/wages',
  subsidies: '/subsidies',
  reports: '/reports',
  settings: '/settings',
};

export const authApi = {
  login: async (credentials) => unwrapData(await api.post(endpoints.auth.login, credentials)),
  register: async (payload) => unwrapData(await api.post(endpoints.auth.register, payload)),
  me: async () => unwrapData(await api.get(endpoints.auth.me)),
  forgotPassword: async (payload) =>
    unwrapData(await api.post(endpoints.auth.forgotPassword, payload)),
  logout: async () => {
    try {
      await api.post(endpoints.auth.logout);
    } catch {
      // Logout proceeds client-side even if backend endpoint is absent
    }
  },
};

export const farmersApi = {
  list: async (params) => unwrapList(await api.get(endpoints.farmers, { params })),
  getById: async (id) => unwrapData(await api.get(`${endpoints.farmers}/${id}`)),
  create: async (payload) => unwrapData(await api.post(endpoints.farmers, payload)),
  update: async (id, payload) => unwrapData(await api.put(`${endpoints.farmers}/${id}`, payload)),
};

export const villagesApi = {
  list: async (params) => unwrapList(await api.get(endpoints.villages, { params })),
  getById: async (id) => unwrapData(await api.get(`${endpoints.villages}/${id}`)),
  getFarmers: async (id) => unwrapList(await api.get(`${endpoints.villages}/${id}/farmers`)),
  create: async (payload) => unwrapData(await api.post(endpoints.villages, payload)),
  update: async (id, payload) => unwrapData(await api.put(`${endpoints.villages}/${id}`, payload)),
};

export const equipmentApi = {
  list: async (params) => unwrapList(await api.get(endpoints.equipment, { params })),
  getById: async (id) => unwrapData(await api.get(`${endpoints.equipment}/${id}`)),
  create: async (payload) => unwrapData(await api.post(endpoints.equipment, payload)),
  update: async (id, payload) => unwrapData(await api.put(`${endpoints.equipment}/${id}`, payload)),
};

export const operatorsApi = {
  list: async (params) => unwrapList(await api.get(endpoints.operators, { params })),
  getById: async (id) => unwrapData(await api.get(`${endpoints.operators}/${id}`)),
  create: async (payload) => unwrapData(await api.post(endpoints.operators, payload)),
  update: async (id, payload) => unwrapData(await api.put(`${endpoints.operators}/${id}`, payload)),
};

export const fieldsApi = {
  listByFarmer: async (farmerId) =>
    unwrapList(await api.get(endpoints.fields, { params: { farmer_id: farmerId } })),
};

export const bookingsApi = {
  list: async (params) => unwrapList(await api.get(endpoints.bookings, { params })),
  getById: async (id) => unwrapData(await api.get(`${endpoints.bookings}/${id}`)),
  create: async (payload) => unwrapData(await api.post(endpoints.bookings, payload)),
  update: async (id, payload) => unwrapData(await api.put(`${endpoints.bookings}/${id}`, payload)),
  cancel: async (id, payload) =>
    unwrapData(await api.patch(`${endpoints.bookings}/${id}/cancel`, payload)),
};

export const schedulingApi = {
  getSchedule: async (params) => unwrapList(await api.get(endpoints.schedule, { params })),
  getAvailability: async (params) =>
    unwrapList(await api.get(endpoints.availability, { params })),
  getConflicts: async (params) =>
    unwrapList(await api.get(endpoints.conflicts, { params })),
  assign: async (bookingId, payload) =>
    unwrapData(await api.post(`${endpoints.bookings}/${bookingId}/assign`, payload)),
};

export const rainfallApi = {
  list: async (params) => unwrapList(await api.get(endpoints.rainfall, { params })),
  create: async (payload) => unwrapData(await api.post(endpoints.rainfall, payload)),
};

export const workTrackingApi = {
  list: async (params) => unwrapList(await api.get(endpoints.workTracking, { params })),
  startJob: async (id, payload) =>
    unwrapData(await api.post(`${endpoints.workTracking}/${id}/start`, payload)),
  completeJob: async (id, payload, isFormData = false) =>
    unwrapData(
      await api.post(
        `${endpoints.workTracking}/${id}/complete`,
        payload,
        isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
      )
    ),
  confirmJob: async (id, payload) =>
    unwrapData(await api.post(`${endpoints.workTracking}/${id}/confirm`, payload)),
};

export const toolRentalsApi = {
  listTools: async (params) => unwrapList(await api.get(endpoints.tools, { params })),
  listRentals: async (params) =>
    unwrapList(await api.get(endpoints.toolRentals, { params })),
  checkout: async (payload) =>
    unwrapData(await api.post(`${endpoints.toolRentals}/checkout`, payload)),
  returnTool: async (id, payload) =>
    unwrapData(await api.post(`${endpoints.toolRentals}/${id}/return`, payload)),
};

export const fuelRecordsApi = {
  list: async (params) => unwrapList(await api.get(endpoints.fuelRecords, { params })),
  getSummary: async (params) =>
    unwrapList(await api.get(`${endpoints.fuelRecords}/summary`, { params })),
  create: async (payload) =>
    unwrapData(await api.post(endpoints.fuelRecords, payload)),
};

export const maintenanceApi = {
  list: async (params) => unwrapList(await api.get(endpoints.maintenance, { params })),
  getAlerts: async () =>
    unwrapData(await api.get(`${endpoints.maintenance}/alerts`)),
  getHistory: async (equipmentId) =>
    unwrapList(await api.get(`${endpoints.maintenance}/equipment/${equipmentId}/history`)),
  create: async (payload) =>
    unwrapData(await api.post(endpoints.maintenance, payload)),
  reportBreakdown: async (payload) =>
    unwrapData(await api.post(`${endpoints.maintenance}/breakdown`, payload)),
};

export const sparePartsApi = {
  list: async (params) => unwrapList(await api.get(endpoints.spareParts, { params })),
  create: async (payload) => unwrapData(await api.post(endpoints.spareParts, payload)),
  updateQuantity: async (id, payload) =>
    unwrapData(await api.patch(`${endpoints.spareParts}/${id}/quantity`, payload)),
};

export const billingApi = {
  list: async (params) => unwrapList(await api.get(endpoints.invoices, { params })),
  getById: async (id) => unwrapData(await api.get(`${endpoints.invoices}/${id}`)),
};

export const paymentsApi = {
  list: async (params) => unwrapList(await api.get(endpoints.payments, { params })),
  create: async (payload) => unwrapData(await api.post(endpoints.payments, payload)),
  getOutstandingDues: async (params) =>
    unwrapList(await api.get(`${endpoints.payments}/dues`, { params })),
};

export const wagesApi = {
  list: async (params) => unwrapList(await api.get(endpoints.wages, { params })),
  getHistory: async (params) =>
    unwrapList(await api.get(`${endpoints.wages}/history`, { params })),
  recordPayment: async (id, payload) =>
    unwrapData(await api.post(`${endpoints.wages}/${id}/pay`, payload)),
};

export const subsidiesApi = {
  list: async (params) => unwrapList(await api.get(endpoints.subsidies, { params })),
  create: async (payload) => unwrapData(await api.post(endpoints.subsidies, payload)),
  update: async (id, payload) =>
    unwrapData(await api.put(`${endpoints.subsidies}/${id}`, payload)),
};

export const dashboardApi = {
  getOwnerDashboard: async (params) =>
    unwrapData(await api.get(endpoints.dashboard, { params })),
};

export default api;
