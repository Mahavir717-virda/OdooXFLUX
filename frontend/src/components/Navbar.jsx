import { LogOut, Menu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ title, subtitle, onMenuClick }) {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();

  const displayName = user?.name || 'User';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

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
        <div className="topbar-user">
          <div className="topbar-avatar" aria-hidden="true">
            {initials}
          </div>
          <div className="topbar-user-info">
            <span className="topbar-user-name">{displayName}</span>
            <span className="role-pill">{role || 'guest'}</span>
          </div>
        </div>

        <button
          type="button"
          className="topbar-logout-btn"
          onClick={handleLogout}
          aria-label="Sign out"
        >
          <LogOut size={15} aria-hidden="true" />
          <span className="topbar-logout-text">Logout</span>
        </button>
      </div>
    </header>
  );
}
