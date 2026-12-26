import { Link } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import InputField from '../components/InputField';
import Button from '../components/Button';
import { API_BASE_URL } from '../services/api';

export default function Login() {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="sidebar-brand-icon" aria-hidden="true">
            <Sprout size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: 18, fontWeight: 700 }}>Dharti Agri Rentals</h1>
            <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
              Equipment Rental Management System
            </p>
          </div>
        </div>

        <div className="api-notice" style={{ marginBottom: 18 }}>
          <span>
            Login UI only. Connect <code>{API_BASE_URL}/auth/login</code> to enable sign-in.
          </span>
        </div>

        <form onSubmit={(e) => e.preventDefault()} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <InputField
            label="Email or Phone"
            name="identifier"
            placeholder="Enter your email or phone"
            disabled
          />
          <InputField
            label="Password"
            name="password"
            type="password"
            placeholder="Enter your password"
            disabled
          />
          <Button type="submit" variant="primary" size="lg" disabled>
            Sign In (API Required)
          </Button>
          <Link to="/" className="btn btn-outline btn-lg" style={{ textAlign: 'center' }}>
            Go to Dashboard Layout
          </Link>
        </form>
      </div>
    </div>
  );
}
