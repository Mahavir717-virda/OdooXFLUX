import { USE_MOCK_DATA } from '../config/appConfig';
import api, { endpoints, unwrapData } from './httpClient';

const MOCK_USER_STORAGE_KEY = 'dharti_mock_user';

function detectDemoRole(identifier = '') {
  const lower = String(identifier).toLowerCase();
  if (lower.includes('farmer')) return 'farmer';
  if (lower.includes('operator')) return 'operator';
  if (lower.includes('manager')) return 'manager';
  return 'admin';
}

export const authApi = {
  login: async (credentials) => {
    if (USE_MOCK_DATA) {
      const identifier = credentials.email || credentials.phone || credentials.identifier || 'admin@dhartiagri.com';
      const role = detectDemoRole(identifier);
      const mockUser = {
        id: 1,
        name:
          role === 'farmer'
            ? 'Rameshbhai Patel'
            : role === 'operator'
            ? 'Vijaybhai Solanki'
            : role === 'manager'
            ? 'Kiran Patel'
            : 'Darshan Raval',
        email: String(identifier).includes('@') ? identifier : `${role}@dhartiagri.com`,
        phone: String(identifier).includes('@') ? '9876543210' : identifier,
        role,
      };
      sessionStorage.setItem(MOCK_USER_STORAGE_KEY, JSON.stringify(mockUser));
      return { token: 'mock-demo-token', user: mockUser };
    }

    return unwrapData(await api.post(endpoints.auth.login, credentials));
  },

  register: async (payload) => {
    if (USE_MOCK_DATA) {
      const mockUser = {
        id: Date.now(),
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        role: 'farmer',
      };
      sessionStorage.setItem(MOCK_USER_STORAGE_KEY, JSON.stringify(mockUser));
      return { token: 'mock-demo-token', user: mockUser };
    }

    return unwrapData(await api.post(endpoints.auth.register, payload));
  },

  me: async () => {
    if (USE_MOCK_DATA) {
      const saved = sessionStorage.getItem(MOCK_USER_STORAGE_KEY);
      if (saved) {
        return { user: JSON.parse(saved) };
      }
      return {
        user: {
          id: 1,
          name: 'Darshan Raval',
          email: 'admin@dhartiagri.com',
          phone: '9876543210',
          role: 'admin',
        },
      };
    }

    return unwrapData(await api.get(endpoints.auth.me));
  },

  forgotPassword: async (payload) => {
    if (USE_MOCK_DATA) {
      return {
        message: 'Demo mode: 6-digit verification code simulated.',
        resend_after_seconds: 60,
      };
    }

    return unwrapData(await api.post(endpoints.auth.forgotPassword, payload));
  },

  verifyResetCode: async (payload) => {
    if (USE_MOCK_DATA) {
      return { verified: true };
    }

    return unwrapData(await api.post(endpoints.auth.verifyResetCode, payload));
  },

  resetPassword: async (payload) => {
    if (USE_MOCK_DATA) {
      return { reset: true };
    }

    return unwrapData(await api.post(endpoints.auth.resetPassword, payload));
  },

  logout: async () => {
    if (USE_MOCK_DATA) {
      sessionStorage.removeItem(MOCK_USER_STORAGE_KEY);
      return;
    }

    try {
      await api.post(endpoints.auth.logout);
    } catch {
      // Logout proceeds client-side even if backend endpoint is absent
    }
  },
};
