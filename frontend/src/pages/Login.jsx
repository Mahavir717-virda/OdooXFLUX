import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn, Sprout } from 'lucide-react';
import InputField from '../components/InputField';
import Button from '../components/Button';
import { ErrorBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login, loading, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/';

  const [form, setForm] = useState({ identifier: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const validate = () => {
    const errors = {};
    const idValue = form.identifier.trim();

    if (!idValue) {
      errors.identifier = 'Please enter your phone number or email address.';
    } else if (idValue.includes('@')) {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(idValue);
      if (!emailOk) errors.identifier = 'Please enter a valid email address.';
    } else {
      const digits = idValue.replace(/[^\d]/g, '');
      if (digits.length < 10) {
        errors.identifier = 'Please enter a valid phone number (at least 10 digits).';
      }
    }

    if (!form.password) {
      errors.password = 'Please enter your password.';
    } else if (form.password.length < 4) {
      errors.password = 'Password must be at least 4 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (apiError) setApiError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setApiError('');
    try {
      await login({
        identifier: form.identifier,
        password: form.password,
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setApiError(err?.message || 'Sign in failed. Please check your credentials.');
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="sidebar-brand-icon" aria-hidden="true">
            <Sprout size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: 19, fontWeight: 700 }}>Dharti Agri Rentals</h1>
            <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
              Sign in to manage agricultural equipment rentals
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: 15 }}
        >
          {apiError && (
            <ErrorBanner message={apiError} onClose={() => setApiError('')} />
          )}

          <InputField
            label="Phone Number or Email"
            name="identifier"
            type="text"
            autoComplete="username"
            placeholder="e.g. 9876543210 or admin@dhartiagri.com"
            value={form.identifier}
            onChange={handleChange}
            error={fieldErrors.identifier}
            required
            disabled={loading}
          />

          <div style={{ position: 'relative' }}>
            <InputField
              label="Password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              error={fieldErrors.password}
              required
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: 10,
                top: 31,
                background: 'transparent',
                border: 'none',
                color: 'var(--color-text-muted)',
                cursor: 'pointer',
                padding: 4,
                display: 'inline-flex',
              }}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            icon={LogIn}
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </Button>

          <p className="auth-helper-note">
            Access is restricted to authorized Dharti Agri Rentals accounts.
          </p>
        </form>
      </div>
    </div>
  );
}
