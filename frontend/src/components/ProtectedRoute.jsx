import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Loading from './Loading';
import { canAccessRoute } from '../config/roles';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, initializing, role } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="auth-page">
        <Loading message="Verifying your session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!canAccessRoute(role, location.pathname)) {
    return (
      <div className="card">
        <div className="state-container">
          <div className="state-icon error">
            <ShieldAlert size={22} aria-hidden="true" />
          </div>
          <h3 className="state-title">Access Restricted</h3>
          <p className="state-description">
            Your role ({role || 'unknown'}) does not have access to this module.
            Please use the navigation menu to open an authorized section.
          </p>
        </div>
      </div>
    );
  }

  return children;
}
