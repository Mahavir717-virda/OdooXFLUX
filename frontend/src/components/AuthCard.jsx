import { Link } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import heroAgri from '../assets/hero-agri.jpg';

export default function AuthCard({
  title,
  description,
  visualTitle = 'Modern Farming Starts With Smart Equipment Access.',
  visualText = 'Manage tractor bookings, fair scheduling, operators, maintenance, and transparent billing in one agricultural platform.',
  children,
}) {
  return (
    <div className="auth-split">
      <div
        className="auth-visual"
        style={{ backgroundImage: `url(${heroAgri})` }}
      >
        <div className="auth-visual-overlay" aria-hidden="true" />
        <div className="auth-visual-content">
          <Link to="/" className="pub-brand" style={{ color: '#ffffff' }}>
            <span
              className="pub-brand-badge"
              style={{ backgroundColor: '#74c69d', color: '#113420' }}
            >
              <Sprout size={20} />
            </span>
            <span>Dharti Agri Rentals</span>
          </Link>
        </div>

        <div className="auth-visual-content">
          <h2 className="auth-visual-title">{visualTitle}</h2>
          <p className="auth-visual-text">{visualText}</p>
        </div>
      </div>

      <div className="auth-form-side">
        <div className="auth-form-card">
          <h1 className="auth-form-heading">{title}</h1>
          {description && <p className="auth-form-desc">{description}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
