import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import AuthCard from '../components/AuthCard';
import InputField from '../components/InputField';
import PasswordInput from '../components/PasswordInput';
import Button from '../components/Button';
import FormError from '../components/FormError';
import LoadingSpinner from '../components/LoadingSpinner';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login, loading, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const validate = () => {
    const errors = {};
    const trimmed = identifier.trim();

    if (!trimmed) {
      errors.identifier = 'Email or phone number is required.';
    } else if (trimmed.includes('@')) {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
      if (!emailOk) errors.identifier = 'Enter a valid email address.';
    } else {
      const digits = trimmed.replace(/[^\d]/g, '');
      if (digits.length < 10) {
        errors.identifier = 'Enter a valid 10-digit phone number.';
      }
    }

    if (!password) {
      errors.password = 'Password is required.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || !validate()) return;

    setApiError('');
    try {
      await login({ identifier, password });
      if (rememberMe) {
        try {
          localStorage.setItem('dharti_remember_identifier', identifier.trim());
        } catch {
          // Ignore storage error
        }
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setApiError(err?.message || 'Unable to sign in. Please verify your credentials.');
    }
  };

  return (
    <AuthCard
      title="Welcome Back"
      description="Sign in to access your Dharti Agri Rentals dashboard."
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 15 }}
      >
        <FormError message={apiError} />

        <InputField
          label="Email or Phone Number"
          name="identifier"
          type="text"
          autoComplete="username"
          placeholder="e.g. 9876543210 or name@example.com"
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: '' }));
            if (apiError) setApiError('');
          }}
          error={fieldErrors.identifier}
          required
          disabled={loading}
        />

        <PasswordInput
          label="Password"
          name="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
            if (apiError) setApiError('');
          }}
          error={fieldErrors.password}
          placeholder="Enter your password"
          required
          disabled={loading}
        />

        <div className="auth-row-between">
          <label className="auth-checkbox">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={loading}
            />
            <span>Remember me</span>
          </label>
          <Link to="/forgot-password" className="auth-link">
            Forgot Password?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={loading}
          style={{ width: '100%' }}
        >
          {loading ? (
            <>
              <LoadingSpinner label="Signing in" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <LogIn size={16} aria-hidden="true" />
              <span>Login</span>
            </>
          )}
        </Button>

        <p className="auth-footer-text">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="auth-link">
            Sign Up
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
