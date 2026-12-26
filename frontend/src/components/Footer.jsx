import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import dhartiLogo from '../assets/dharti-logo.png';

export default function Footer() {
  return (
    <footer id="contact" className="pub-footer">
      <div className="landing-container">
        <div className="pub-footer-grid">
          <div>
            <Link to="/" className="pub-brand" style={{ color: '#ffffff', marginBottom: 12 }}>
              <span
                className="pub-brand-badge"
                style={{ backgroundColor: '#ffffff', padding: 3, overflow: 'hidden' }}
              >
                <img
                  src={dhartiLogo}
                  alt="Dharti Agri Rentals"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </span>
              <span>Dharti Agri Rentals</span>
            </Link>
            <p style={{ fontSize: 13.5, lineHeight: 1.65, color: '#bfd7c8', maxWidth: 340, marginTop: 10 }}>
              A modern agricultural equipment rental platform helping farmers and
              fleet operators manage tractors, harvesters, scheduling, and billing
              from one place.
            </p>
          </div>

          <div>
            <h4 className="pub-footer-title">Quick Links</h4>
            <ul className="pub-footer-links">
              <li><a href="/#home">Home</a></li>
              <li><a href="/#about">About Us</a></li>
              <li><a href="/#features">Features</a></li>
              <li><a href="/#how-it-works">How It Works</a></li>
              <li><Link to="/login">Login</Link></li>
              <li><Link to="/signup">Create Account</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="pub-footer-title">Contact</h4>
            <ul className="pub-footer-links">
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Phone size={15} aria-hidden="true" />
                <span>+91 00000 00000 (Placeholder)</span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Mail size={15} aria-hidden="true" />
                <span>support@dhartiagri.example</span>
              </li>
              <li style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <MapPin size={15} style={{ marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
                <span>Krishi Seva Kendra, Gujarat, India (Placeholder)</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pub-footer-bottom">
          <span>&copy; {new Date().getFullYear()} Dharti Agri Rentals. All rights reserved.</span>
          <span>Agricultural Equipment Rental Management System</span>
        </div>
      </div>
    </footer>
  );
}
