import { createContext, useContext, useState } from 'react';
import { API_BASE_URL } from '../services/api';

const AuthContext = createContext(null);

/**
 * Authentication state shell.
 * Backend login/session verification is not connected yet.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('dharti_token'));
  const [loading, setLoading] = useState(false);

  const login = async () => {
    setLoading(true);
    try {
      throw new Error(
        `Authentication API is not connected yet (${API_BASE_URL}/auth/login).`
      );
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('dharti_token');
    setToken(null);
    setUser(null);
  };

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    login,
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
