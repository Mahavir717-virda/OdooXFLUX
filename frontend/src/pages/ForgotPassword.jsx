import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Info, Send } from 'lucide-react';
import AuthCard from '../components/AuthCard';
import InputField from '../components/InputField';
import Button from '../components/Button';
import FormError from '../components/FormError';
import LoadingSpinner from '../components/LoadingSpinner';
import { authApi, endpoints } from '../services/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [apiError, setApiError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = email.trim();

    if (!trimmed) {
      setFieldError('Registered email address is required.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      setFieldError('Enter a valid email address.');
      return;
    }

    setFieldError('');
    setApiError('');
    setSuccessMessage('');
    setLoading(true);

    try {
      // Integration point: connects to backend POST /auth/forgot-password
      const response = await authApi.forgotPassword({ email: trimmed });
      setSuccessMessage(
        response?.message ||
          'Reset request accepted by the server. Please check your registered email.'
      );
    } catch (err) {
      setApiError(
        err?.message ||
          `Password reset API (${endpoints.auth.forgotPassword}) is not available yet.`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title="Forgot Your Password?"
      description="Don't worry. Enter your registered email address and follow the instructions to reset your password."
      visualTitle="Account Recovery, Made Simple."
      visualText="We'll connect your request directly to the Dharti Agri Rentals authentication server."
    >
      <div
        className="api-notice"
        role="note"
        style={{ marginBottom: 16, fontSize: 12.5 }}
      >
        <Info size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
        <span>
          Backend integration point: <code>POST {endpoints.auth.forgotPassword}</code>. No email is sent until the backend enables this endpoint.
        </span>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 15 }}
      >
        <FormError message={apiError} />
        {successMessage && (
          <div className="form-success-box" role="status">
            <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
        )}

        <InputField
          label="Registered Email Address"
          name="email"
          type="email"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldError) setFieldError('');
            if (apiError) setApiError('');
          }}
          error={fieldError}
          required
          disabled={loading}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={loading}
          style={{ width: '100%' }}
        >
          {loading ? (
            <>
              <LoadingSpinner label="Sending reset link" />
              <span>Sending Request...</span>
            </>
          ) : (
            <>
              <Send size={16} aria-hidden="true" />
              <span>Send Reset Link</span>
            </>
          )}
        </Button>

        <p className="auth-footer-text">
          <Link
            to="/login"
            className="auth-link"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Login</span>
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
