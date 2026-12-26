import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronLeft,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Search,
  Tractor,
  Wallet,
  X,
} from 'lucide-react';
import dhartiLogo from '../assets/dharti-logo.png';
import { useAuth } from '../context/AuthContext';
import { canAccessRoute, ROLES } from '../config/roles';
import LeafSearchBar from './LeafSearchBar';

const SIDEBAR_GROUPS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    path: '/dashboard',
    children: [],
  },
  {
    id: 'directory',
    label: 'Directory & Fleet',
    icon: Tractor,
    children: [
      { label: 'Farmers', path: '/farmers' },
      { label: 'Villages', path: '/villages' },
      { label: 'Equipment', path: '/equipment' },
      { label: 'Operators', path: '/operators' },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    icon: ClipboardList,
    children: [
      {
        label: 'Bookings',
        path: '/bookings',
        roleLabels: {
          [ROLES.OPERATOR]: 'Assigned Jobs',
          [ROLES.FARMER]: 'My Bookings',
        },
      },
      { label: 'Schedule', path: '/schedule' },
      {
        label: 'Work Tracking',
        path: '/work-tracking',
        roleLabels: {
          [ROLES.FARMER]: 'Work Confirmations',
        },
      },
      { label: 'Tool Rentals', path: '/tool-rentals' },
      { label: 'Maintenance', path: '/maintenance' },
      { label: 'Fuel Records', path: '/fuel-records' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance & Admin',
    icon: Wallet,
    children: [
      { label: 'Invoices', path: '/invoices' },
      { label: 'Payments', path: '/payments' },
      { label: 'Reports', path: '/reports' },
      { label: 'Settings', path: '/settings' },
    ],
  },
];

export default function Sidebar({ isOpen, onClose, pinned, onTogglePin }) {
  const { user, role, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const sideRef = useRef(null);
  const [mini, setMini] = useState(!pinned);
  const [jelly, setJelly] = useState(false);
  const [openGroups, setOpenGroups] = useState({
    directory: true,
    operations: true,
    finance: true,
  });
  const [flyout, setFlyout] = useState(null); // { group, top }

  const visibleGroups = SIDEBAR_GROUPS.map((group) => {
    if (group.path) {
      return canAccessRoute(role, group.path) ? group : null;
    }
    const allowedChildren = group.children.filter((item) =>
      canAccessRoute(role, item.path)
    );
    return allowedChildren.length > 0 ? { ...group, children: allowedChildren } : null;
  }).filter(Boolean);

  const triggerJelly = () => {
    setJelly(false);
    window.requestAnimationFrame(() => {
      setJelly(true);
    });
  };

  const setExpanded = (expand) => {
    const nextMini = !expand;
    setMini((currentMini) => {
      if (currentMini === nextMini) return currentMini;
      triggerJelly();
      return nextMini;
    });
    if (nextMini) setFlyout(null);
  };

  useEffect(() => {
    if (!flyout) return;
    const handleOutside = (e) => {
      if (!e.target.closest('.sidebar-flyout') && !e.target.closest('.fside-group-btn')) {
        setFlyout(null);
      }
    };
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [flyout]);

  const handleToggleClick = () => {
    const nextPinned = !pinned;
    onTogglePin?.(nextPinned);
    if (nextPinned) {
      setExpanded(true);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const displayName = user?.name || 'User';
  const roleLabel = role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Guest';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isCollapsed = mini && !isOpen;

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        ref={sideRef}
        className={`fside ${isCollapsed ? 'mini' : ''} ${pinned ? 'pinned' : ''} ${
          jelly ? 'jelly' : ''
        } ${isOpen ? 'mobile-open' : ''}`}
        aria-label="Main navigation"
        onMouseEnter={() => {
          if (window.innerWidth > 760) setExpanded(true);
        }}
        onMouseLeave={() => {
          if (window.innerWidth > 760 && !pinned) setExpanded(false);
        }}
        onAnimationEnd={(e) => {
          if (e.animationName === 'jelly') setJelly(false);
        }}
      >
        <button
          type="button"
          className="fside-toggle"
          onClick={handleToggleClick}
          aria-label="Collapse or expand sidebar"
          title={pinned ? 'Unpin sidebar' : 'Pin sidebar open'}
        >
          <ChevronLeft size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="fside-mobile-close"
          onClick={onClose}
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>

        <div className="fside-brand">
          <span
            className="fside-logo"
            style={{ background: '#ffffff', padding: 3, overflow: 'hidden' }}
          >
            <img
              src={dhartiLogo}
              alt="Dharti Agri Rentals"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </span>
          <div className="fside-label-block">
            <b>Dharti Agri</b>
            <small>Equipment Rentals</small>
          </div>
        </div>

        <div className="fside-search-wrap">
          <Search size={16} className="fside-search-icon" aria-hidden="true" />
          <LeafSearchBar placeholder="Search" />
        </div>

        <nav className="fside-nav">
          <h2 className="fside-section-heading">Main</h2>
          {visibleGroups.map((group) => {
            const Icon = group.icon;
            if (group.path) {
              return (
                <NavLink
                  key={group.id}
                  to={group.path}
                  end={group.path === '/dashboard'}
                  title={group.label}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `fside-group-btn ${isActive ? 'on' : ''}`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span className="fside-text">{group.label}</span>
                </NavLink>
              );
            }

            const hasActiveChild = group.children.some((c) => c.path === pathname);
            const isGroupOpen = Boolean(openGroups[group.id]);

            return (
              <div key={group.id}>
                <button
                  type="button"
                  title={group.label}
                  className={`fside-group-btn ${isGroupOpen ? 'open' : ''} ${
                    hasActiveChild ? 'has' : ''
                  }`}
                  onMouseEnter={(e) => {
                    if (isCollapsed && window.innerWidth > 760) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const top = Math.min(rect.top, window.innerHeight - 240);
                      setFlyout({ group, top });
                    }
                  }}
                  onClick={(e) => {
                    if (isCollapsed && window.innerWidth > 760) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const top = Math.min(rect.top, window.innerHeight - 240);
                      setFlyout({ group, top });
                    } else {
                      setOpenGroups((prev) => ({
                        ...prev,
                        [group.id]: !prev[group.id],
                      }));
                    }
                  }}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span className="fside-text">{group.label}</span>
                  <ChevronDown size={15} className="fside-chev" aria-hidden="true" />
                </button>

                {isGroupOpen && !isCollapsed && (
                  <div className="fside-sub">
                    {group.children.map((child) => {
                      const childLabel = child.roleLabels?.[role] || child.label;
                      return (
                        <NavLink
                          key={child.path}
                          to={child.path}
                          onClick={onClose}
                          className={({ isActive }) =>
                            `fside-sub-link ${isActive ? 'on' : ''}`
                          }
                        >
                          {childLabel}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="fside-user">
          <span className="fside-logo fside-avatar" aria-hidden="true">
            {initials}
          </span>
          <div className="fside-label-block">
            <b>{displayName}</b>
            <small>{roleLabel}</small>
          </div>
          <button
            type="button"
            className="fside-logout"
            onClick={handleLogout}
            aria-label="Logout"
            title="Logout"
          >
            <LogOut size={17} aria-hidden="true" />
          </button>
        </div>
      </aside>

      {flyout && isCollapsed && (
        <div
          className="sidebar-flyout"
          style={{ top: flyout.top }}
          onMouseLeave={() => setFlyout(null)}
        >
          {flyout.group.children.map((child) => {
            const childLabel = child.roleLabels?.[role] || child.label;
            return (
              <NavLink
                key={child.path}
                to={child.path}
                onClick={() => setFlyout(null)}
                className={({ isActive }) =>
                  `fside-fly-link ${isActive ? 'on' : ''}`
                }
              >
                {childLabel}
              </NavLink>
            );
          })}
        </div>
      )}
    </>
  );
}
