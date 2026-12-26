import { Link } from 'react-router-dom';
import GoldenLeavesCanvas from './GoldenLeavesCanvas';
import loginSunrise from '../assets/login-sunrise.jpg';
import dhartiLogo from '../assets/dharti-logo.png';

export default function AuthCard({
  title,
  description,
  visualTitle = 'Smart Farming Starts Here.',
  visualText = 'Book tractors, harvesters, and implements with fair scheduling, verified work logs, and transparent billing.',
  children,
}) {
  return (
    <div className="sunrise-auth">
      <div
        className="sunrise-auth-bg"
        style={{
          backgroundImage: `linear-gradient(115deg, rgba(23, 53, 38, 0.78), rgba(23, 53, 38, 0.36) 45%, rgba(23, 53, 38, 0.18)), url(${loginSunrise})`,
        }}
        aria-hidden="true"
      />
      <GoldenLeavesCanvas />

      <div className="sunrise-wrap">
        <div className="sunrise-story">
          <Link to="/" className="sunrise-brand">
            <span
              className="sunrise-brand-dot"
              style={{ background: '#ffffff', padding: 4, overflow: 'hidden' }}
            >
              <img
                src={dhartiLogo}
                alt="Dharti Agri Rentals"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </span>
            <span>Dharti Agri Rentals</span>
          </Link>

          <h1>{visualTitle}</h1>
          <p>{visualText}</p>
        </div>

        <div className="sunrise-form-card">
          <h2>{title}</h2>
          {description && <p className="sunrise-form-desc">{description}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
