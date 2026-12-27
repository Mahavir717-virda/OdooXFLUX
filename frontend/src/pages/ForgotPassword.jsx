import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, KeyRound, Send, ShieldCheck, X } from 'lucide-react';
import AuthCard from '../components/AuthCard';
import InputField from '../components/InputField';
import PasswordInput from '../components/PasswordInput';
import PasswordStrength from '../components/PasswordStrength';
import Button from '../components/Button';
import FormError from '../components/FormError';
import LoadingSpinner from '../components/LoadingSpinner';
import { authApi } from '../services/api';
import { evaluatePassword } from '../utils/passwordValidation';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPassword() {
  const navigate = useNavigate();

  // step: 'email' -> 'code' -> 'password' -> 'done'
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [cooldown, setCooldown] = useState(0);
  const [fieldError, setFieldError] = useState('');
  const [apiError, setApiError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const passwordCheck = evaluatePassword(newPassword);
  const showPasswordMatch = confirmPassword.length > 0;
  const passwordsMatch = confirmPassword === newPassword && newPassword.length > 0;

  const sendCode = async ({ isResend = false } = {}) => {
    const trimmed = email.trim().toLowerCase();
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
    setStatusMessage('');
    setLoading(true);

    try {
      const response = await authApi.forgotPassword({ email: trimmed });
      setEmail(trimmed);
      setCooldown(Number(response?.resend_after_seconds) || 60);
      setStatusMessage(
        response?.message ||
          'If an account exists with this email, a 6-digit verification code has been sent.'
      );
      if (isResend) {
        setCode('');
      }
      setStep('code');
    } catch (err) {
      setApiError(err?.message || 'Unable to send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    sendCode();
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    if (loading) return;
    const cleanCode = code.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setFieldError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setFieldError('');
    setApiError('');
    setStatusMessage('');
    setLoading(true);

    try {
      await authApi.verifyResetCode({ email: email.trim().toLowerCase(), code: cleanCode });
      setCode(cleanCode);
      setStatusMessage('Code verified! Choose a new password below.');
      setStep('password');
    } catch (err) {
      setApiError(err?.message || 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (loading) return;

    if (!newPassword) {
      setFieldError('New password is required.');
      return;
    }
    if (!passwordCheck.isStrongEnough) {
      setFieldError('Please choose a stronger password.');
      return;
    }
    if (confirmPassword !== newPassword) {
      setFieldError('Passwords do not match.');
      return;
    }

    setFieldError('');
    setApiError('');
    setStatusMessage('');
    setLoading(true);

    try {
      await authApi.resetPassword({
        email: email.trim().toLowerCase(),
        code: code.trim(),
        new_password: newPassword,
      });
      setStep('done');
      setStatusMessage('Your password has been reset successfully. Redirecting to login...');
      setTimeout(() => navigate('/login', { replace: true }), 2000);
    } catch (err) {
      setApiError(err?.message || 'Unable to reset password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const titleByStep = {
    email: 'Forgot Your Password?',
    code: 'Enter Verification Code',
    password: 'Set New Password',
    done: 'Password Reset Complete',
  };

  const descriptionByStep = {
    email: 'Enter your registered email address to receive a 6-digit verification code.',
    code: `We sent a 6-digit verification code to ${email}. It expires in 10 minutes.`,
    password: 'Create a strong new password for your Dharti Agri Rentals account.',
    done: 'You can now sign in with your new password.',
  };

  return (
    <AuthCard
      title={titleByStep[step]}
      description={descriptionByStep[step]}
      visualTitle="Account Recovery, Made Simple."
      visualText="Verify your identity with a secure 6-digit email code and reset your password in seconds."
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 16,
          fontSize: 12,
          color: '#5c6358',
        }}
        aria-label="Password reset progress"
      >
        {[
          { key: 'email', label: '1. Email' },
          { key: 'code', label: '2. 6-Digit Code' },
          { key: 'password', label: '3. New Password' },
        ].map((item, idx) => {
          const order = { email: 0, code: 1, password: 2, done: 3 };
          const active = order[step] === idx;
          const completed = order[step] > idx;
          return (
            <span
              key={item.key}
              style={{
                flex: 1,
                textAlign: 'center',
                padding: '6px 4px',
                borderRadius: 6,
                border: `1px solid ${active || completed ? '#143d28' : '#e2e0d8'}`,
                background: completed ? '#143d28' : active ? '#eef5f0' : '#ffffff',
                color: completed ? '#ffffff' : active ? '#143d28' : '#778075',
                fontWeight: active || completed ? 600 : 500,
              }}
            >
              {item.label}
            </span>
          );
        })}
      </div>

      <FormError message={apiError} />
      {statusMessage && (
        <div className="form-success-box" role="status" style={{ marginBottom: 12 }}>
          <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {step === 'email' && (
        <form
          onSubmit={handleRequestSubmit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: 15 }}
        >
          <InputField
            label="Registered Email Address"
            name="email"
            type="email"
            placeholder="name@example.com"
            autoComplete="email"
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
                <LoadingSpinner label="Sending code" />
                <span>Sending Code...</span>
              </>
            ) : (
              <>
                <Send size={16} aria-hidden="true" />
                <span>Send 6-Digit Code</span>
              </>
            )}
          </Button>
        </form>
      )}

      {step === 'code' && (
        <form
          onSubmit={handleVerifyCode}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: 15 }}
        >
          <InputField
            label="6-Digit Verification Code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Enter 6-digit code"
            maxLength={6}
            value={code}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
              setCode(digits);
              if (fieldError) setFieldError('');
              if (apiError) setApiError('');
            }}
            error={fieldError}
            required
            disabled={loading}
            style={{ letterSpacing: '0.35em', fontSize: 18, textAlign: 'center', fontWeight: 600 }}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={loading || code.length !== 6}
            style={{ width: '100%' }}
          >
            {loading ? (
              <>
                <LoadingSpinner label="Verifying code" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Verify Code</span>
              </>
            )}
          </Button>

          <div className="auth-row-between" style={{ fontSize: 13 }}>
            <button
              type="button"
              className="auth-link"
              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
              onClick={() => {
                setStep('email');
                setCode('');
                setFieldError('');
                setApiError('');
                setStatusMessage('');
              }}
              disabled={loading}
            >
              Change email
            </button>

            <button
              type="button"
              className="auth-link"
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: cooldown > 0 || loading ? 'not-allowed' : 'pointer',
                opacity: cooldown > 0 || loading ? 0.6 : 1,
              }}
              onClick={() => sendCode({ isResend: true })}
              disabled={cooldown > 0 || loading}
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}
            </button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form
          onSubmit={handleResetPassword}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div>
            <PasswordInput
              label="New Password"
              name="newPassword"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (fieldError) setFieldError('');
                if (apiError) setApiError('');
              }}
              error={fieldError && !passwordCheck.isStrongEnough ? fieldError : ''}
              placeholder="Create a strong new password"
              autoComplete="new-password"
              required
              disabled={loading}
            />
            <PasswordStrength password={newPassword} />
          </div>

          <div>
            <PasswordInput
              label="Confirm New Password"
              name="confirmPassword"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldError) setFieldError('');
                if (apiError) setApiError('');
              }}
              error={fieldError && passwordCheck.isStrongEnough ? fieldError : ''}
              placeholder="Re-enter your new password"
              autoComplete="new-password"
              required
              disabled={loading}
            />
            {showPasswordMatch && (
              <div
                className={`pw-match-status ${passwordsMatch ? 'match' : 'mismatch'}`}
                role="status"
              >
                {passwordsMatch ? (
                  <>
                    <Check size={14} aria-hidden="true" />
                    <span>Passwords match</span>
                  </>
                ) : (
                  <>
                    <X size={14} aria-hidden="true" />
                    <span>Passwords do not match</span>
                  </>
                )}
              </div>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={loading || !passwordCheck.isStrongEnough || !passwordsMatch}
            style={{ width: '100%' }}
          >
            {loading ? (
              <>
                <LoadingSpinner label="Resetting password" />
                <span>Resetting Password...</span>
              </>
            ) : (
              <>
                <KeyRound size={16} aria-hidden="true" />
                <span>Reset Password</span>
              </>
            )}
          </Button>
        </form>
      )}

      {step === 'done' && (
        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => navigate('/login', { replace: true })}
          style={{ width: '100%' }}
        >
          Go to Login
        </Button>
      )}

      <p className="auth-footer-text" style={{ marginTop: 16 }}>
        <Link
          to="/login"
          className="auth-link"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Login</span>
        </Link>
      </p>
    </AuthCard>
  );
}
