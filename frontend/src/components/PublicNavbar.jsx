import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import dhartiLogo from '../assets/dharti-logo.png';

export default function PublicNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { label: 'Home', href: '/#home' },
    { label: 'About Us', href: '/#about' },
    { label: 'Features', href: '/#features' },
    { label: 'How It Works', href: '/#how-it-works' },
    { label: 'Contact', href: '/#contact' },
  ];

  return (
    <header className="pub-navbar">
      <div className="pub-navbar-inner">
        <Link to="/" className="pub-brand">
          <span
            className="pub-brand-badge"
            style={{ background: '#ffffff', padding: 2, overflow: 'hidden' }}
          >
            <img
              src={dhartiLogo}
              alt="Dharti Agri Rentals"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </span>
          <span>Dharti Agri Rentals</span>
        </Link>

        <nav aria-label="Landing navigation">
          <ul className="pub-nav-links">
            {navItems.map((item) => (
              <li key={item.label}>
                <a href={item.href} className="pub-nav-link">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="pub-nav-actions">
          <Link to="/login" className="btn btn-outline">
            Login
          </Link>
          <Link to="/signup" className="btn btn-primary">
            Get Started
          </Link>
        </div>

        <button
          type="button"
          className="pub-mobile-toggle"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <div className={`pub-mobile-menu ${menuOpen ? 'open' : ''}`}>
        {navItems.map((item) => (
          <a
            key={item.label}
            href={item.href}
            className="pub-nav-link"
            onClick={() => setMenuOpen(false)}
          >
            {item.label}
          </a>
        ))}
        <div style={{ display: 'flex', gap: 10, paddingTop: 8 }}>
          <Link
            to="/login"
            className="btn btn-outline"
            style={{ flex: 1 }}
            onClick={() => setMenuOpen(false)}
          >
            Login
          </Link>
          <Link
            to="/signup"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => setMenuOpen(false)}
          >
            Get Started
          </Link>
        </div>
      </div>
    </header>
  );
}
