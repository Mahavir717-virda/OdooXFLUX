import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, setUnauthorizedHandler, tokenStorage } from '../services/api';

const AuthContext = createContext(null);

function normalizeRole(role) {
  return typeof role === 'string' ? role.trim().toLowerCase() : '';
}

function normalizeUser(rawUser) {
  if (!rawUser || typeof rawUser !== 'object') return null;
  return {
    id: rawUser.id ?? rawUser._id ?? null,
    name: rawUser.name || rawUser.fullName || rawUser.full_name || rawUser.email || rawUser.phone || 'User',
    email: rawUser.email || '',
    phone: rawUser.phone || '',
    role: normalizeRole(rawUser.role),
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(() => Boolean(tokenStorage.get()));
  const [loading, setLoading] = useState(false);

  const clearSession = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
  }, []);

  // Register global 401 handler so expired/invalid tokens log the user out
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // Verify existing JWT against /auth/me on initial load
  useEffect(() => {
    const existingToken = tokenStorage.get();
    if (!existingToken) {
      return;
    }

    let cancelled = false;
    authApi
      .me()
      .then((data) => {
        if (!cancelled) {
          const resolvedUser = normalizeUser(data?.user ?? data);
          if (resolvedUser) {
            setUser(resolvedUser);
          } else {
            clearSession();
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = useCallback(async ({ identifier, password }) => {
    setLoading(true);
    try {
      const trimmed = identifier.trim();
      const isEmail = trimmed.includes('@');
      const payload = isEmail
        ? { email: trimmed, identifier: trimmed, password }
        : { phone: trimmed, identifier: trimmed, password };

      const result = await authApi.login(payload);
      const token = result?.token || result?.accessToken || result?.access_token;
      const resolvedUser = normalizeUser(result?.user ?? result);

      if (!token) {
        throw { message: 'Login response did not include an authentication token.' };
      }

      if (!resolvedUser) {
        throw { message: 'Login response did not include user profile details.' };
      }

      tokenStorage.set(token);
      setUser(resolvedUser);
      return resolvedUser;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (payload) => {
    setLoading(true);
    try {
      const result = await authApi.register(payload);
      const token = result?.token || result?.accessToken || result?.access_token;
      const resolvedUser = normalizeUser(result?.user ?? result);
      if (token && resolvedUser) {
        tokenStorage.set(token);
        setUser(resolvedUser);
      }
      return { token: Boolean(token), user: resolvedUser, raw: result };
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    clearSession();
  }, [clearSession]);

  const value = {
    user,
    role: user?.role || '',
    loading,
    initializing,
    isAuthenticated: Boolean(user && tokenStorage.get()),
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}

export default AuthContext;
