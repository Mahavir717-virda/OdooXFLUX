import { Menu, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ title, subtitle, onMenuClick }) {
  const { user } = useAuth();
  const displayName = user?.name || 'Admin User';
  const displayRole = user?.role || 'Not Signed In';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="topbar-menu-btn"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>
        <div className="topbar-title-group">
          <h1 className="topbar-title">{title}</h1>
          {subtitle && <p className="topbar-subtitle">{subtitle}</p>}
        </div>
      </div>

      <div className="topbar-right">
        <div className="topbar-search" aria-label="Global search (UI only)">
          <Search size={15} aria-hidden="true" />
          <input
            type="text"
            placeholder="Search (connect API)..."
            disabled
            aria-label="Search disabled until API is connected"
          />
        </div>

        <div className="topbar-user">
          <div className="topbar-avatar" aria-hidden="true">
            {initials}
          </div>
          <div className="topbar-user-info">
            <span className="topbar-user-name">{displayName}</span>
            <span className="topbar-user-role">{displayRole}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
