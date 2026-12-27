import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Check, UserPlus, X } from 'lucide-react';
import AuthCard from '../components/AuthCard';
import InputField from '../components/InputField';
import PasswordInput from '../components/PasswordInput';
import PasswordStrength from '../components/PasswordStrength';
import Button from '../components/Button';
import FormError from '../components/FormError';
import LoadingSpinner from '../components/LoadingSpinner';
import { useAuth } from '../context/AuthContext';
import { evaluatePassword } from '../utils/passwordValidation';

const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Signup() {
  const { register, loading, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [touched, setTouched] = useState({});
  const [apiError, setApiError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const passwordCheck = evaluatePassword(password);
  const normalizedPhone = phone.replace(/[^\d]/g, '').slice(-10);

  const errors = {
    fullName: !fullName.trim()
      ? 'Full name is required.'
      : fullName.trim().length < 2
      ? 'Full name must be at least 2 characters.'
      : '',
    phone: !phone.trim()
      ? 'Phone number is required.'
      : !INDIAN_PHONE_REGEX.test(phone.trim()) &&
        !(phone.trim().startsWith('+91') && INDIAN_PHONE_REGEX.test(normalizedPhone))
      ? 'Enter a valid 10-digit Indian mobile number.'
      : '',
    village: !village.trim()
      ? 'Village name is required.'
      : village.trim().length < 2
      ? 'Enter a valid village name.'
      : '',
    email: !email.trim()
      ? 'Email address is required.'
      : !EMAIL_REGEX.test(email.trim())
      ? 'Enter a valid email address.'
      : '',
    password: !password
      ? 'Password is required.'
      : !passwordCheck.isStrongEnough
      ? 'Please choose a stronger password.'
      : '',
    confirmPassword: !confirmPassword
      ? 'Please confirm your password.'
      : confirmPassword !== password
      ? 'Passwords do not match.'
      : '',
  };

  const isFormValid = Object.values(errors).every((msg) => !msg);
  const showPasswordMatch = confirmPassword.length > 0;
  const passwordsMatch = confirmPassword === password && password.length > 0;

  const markTouched = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      fullName: true,
      phone: true,
      village: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    if (loading || !isFormValid) return;

    setApiError('');
    setSuccessMessage('');

    try {
      const result = await register({
        name: fullName.trim(),
        phone: normalizedPhone,
        village: village.trim(),
        email: email.trim(),
        password,
        role: 'farmer',
      });

      if (result.token) {
        navigate('/dashboard', { replace: true });
      } else {
        setSuccessMessage('Account created successfully. Please log in to continue.');
        setTimeout(() => navigate('/login'), 1200);
      }
    } catch (err) {
      setApiError(
        err?.message || 'Unable to create your account right now. Please try again.'
      );
    }
  };

  return (
    <AuthCard
      title="Create Your Dharti Account"
      description="Join Dharti Agri Rentals and simplify your agricultural equipment management."
      visualTitle="One Simple Platform For Every Harvest Season."
      visualText="Register to book tractors, harvesters, and implements with fair scheduling and transparent billing."
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <FormError message={apiError} />
        {successMessage && (
          <div className="form-success-box" role="status">
            <Check size={17} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
        )}

        <InputField
          label="Full Name"
          name="fullName"
          type="text"
          placeholder="Enter your full name"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            if (apiError) setApiError('');
          }}
          onBlur={() => markTouched('fullName')}
          error={touched.fullName ? errors.fullName : ''}
          required
          disabled={loading}
        />

        <InputField
          label="Phone Number"
          name="phone"
          type="tel"
          placeholder="10-digit Indian mobile number"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (apiError) setApiError('');
          }}
          onBlur={() => markTouched('phone')}
          error={touched.phone ? errors.phone : ''}
          required
          disabled={loading}
        />

        <InputField
          label="Village"
          name="village"
          type="text"
          placeholder="Enter your village name"
          value={village}
          onChange={(e) => {
            setVillage(e.target.value);
            if (apiError) setApiError('');
          }}
          onBlur={() => markTouched('village')}
          error={touched.village ? errors.village : ''}
          required
          disabled={loading}
        />

        <InputField
          label="Email Address"
          name="email"
          type="email"
          placeholder="name@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (apiError) setApiError('');
          }}
          onBlur={() => markTouched('email')}
          error={touched.email ? errors.email : ''}
          required
          disabled={loading}
        />

        <div>
          <PasswordInput
            label="Password"
            name="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (apiError) setApiError('');
            }}
            error={touched.password && !passwordCheck.isStrongEnough ? errors.password : ''}
            placeholder="Create a strong password"
            autoComplete="new-password"
            required
            disabled={loading}
          />
          <PasswordStrength password={password} />
        </div>

        <div>
          <PasswordInput
            label="Confirm Password"
            name="confirmPassword"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (apiError) setApiError('');
            }}
            placeholder="Re-enter your password"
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
          disabled={!isFormValid || loading}
          style={{ width: '100%', marginTop: 4 }}
        >
          {loading ? (
            <>
              <LoadingSpinner label="Creating account" />
              <span>Creating Account...</span>
            </>
          ) : (
            <>
              <UserPlus size={16} aria-hidden="true" />
              <span>Create Account</span>
            </>
          )}
        </Button>

        <p className="auth-footer-text">
          Already have an account?{' '}
          <Link to="/login" className="auth-link">
            Login
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
