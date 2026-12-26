import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  MapPin,
  Tractor,
  UserCog,
  ClipboardList,
  CalendarDays,
  Timer,
  Wrench,
  Hammer,
  Fuel,
  FileText,
  CreditCard,
  BarChart3,
  Settings,
  X,
} from 'lucide-react';
import dhartiLogo from '../assets/dharti-logo.png';
import { useAuth } from '../context/AuthContext';
import { canAccessRoute, ROLES } from '../config/roles';

const NAVIGATION_GROUPS = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Directory & Fleet',
    items: [
      { label: 'Farmers', path: '/farmers', icon: Users },
      { label: 'Villages', path: '/villages', icon: MapPin },
      { label: 'Equipment', path: '/equipment', icon: Tractor },
      { label: 'Operators', path: '/operators', icon: UserCog },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        label: 'Bookings',
        path: '/bookings',
        icon: ClipboardList,
        roleLabels: {
          [ROLES.OPERATOR]: 'Assigned Jobs',
          [ROLES.FARMER]: 'My Bookings',
        },
      },
      { label: 'Schedule', path: '/schedule', icon: CalendarDays },
      {
        label: 'Work Tracking',
        path: '/work-tracking',
        icon: Timer,
        roleLabels: {
          [ROLES.FARMER]: 'Work Confirmations',
        },
      },
      { label: 'Tool Rentals', path: '/tool-rentals', icon: Hammer },
      { label: 'Maintenance', path: '/maintenance', icon: Wrench },
      { label: 'Fuel Records', path: '/fuel-records', icon: Fuel },
    ],
  },
  {
    label: 'Finance & Admin',
    items: [
      { label: 'Invoices', path: '/invoices', icon: FileText },
      { label: 'Payments', path: '/payments', icon: CreditCard },
      { label: 'Reports', path: '/reports', icon: BarChart3 },
      { label: 'Settings', path: '/settings', icon: Settings },
    ],
  },
];

export default function Sidebar({ isOpen, onClose }) {
  const { role } = useAuth();

  const visibleGroups = NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessRoute(role, item.path)),
  })).filter((group) => group.items.length > 0);

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <div
              className="sidebar-brand-icon"
              aria-hidden="true"
              style={{ background: '#ffffff', padding: 2, overflow: 'hidden' }}
            >
              <img
                src={dhartiLogo}
                alt="Dharti Agri Rentals"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
            <div className="sidebar-brand-text">
              <span className="sidebar-brand-name">Dharti Agri</span>
              <span className="sidebar-brand-sub">Equipment Rentals</span>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <div className="sidebar-group-label">{group.label}</div>
              <ul className="sidebar-list">
                {group.items.map(({ label, path, icon: Icon, roleLabels }) => {
                  const displayLabel = roleLabels?.[role] || label;
                  return (
                    <li key={path}>
                      <NavLink
                        to={path}
                        end={path === '/'}
                        onClick={onClose}
                        className={({ isActive }) =>
                          `sidebar-link ${isActive ? 'active' : ''}`
                        }
                      >
                        <Icon size={17} aria-hidden="true" />
                        <span>{displayLabel}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          Dharti Agri Rentals &middot; Role: {role || 'guest'}
        </div>
      </aside>
    </>
  );
}
