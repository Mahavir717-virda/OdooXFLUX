import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import dhartiLogo from '../assets/dharti-logo.png';
import { DASHBOARD_NAVIGATION } from '../config/navigationMenu';
import { canAccessRoute } from '../config/roles';
import { useAuth } from '../context/AuthContext';

function MenuItem({ item, role, onNavigate }) {
  const Icon = item.icon;
  const title = item.roleLabels?.[role] || item.title;

  return (
    <Link to={item.href} className="reverb-menu-item" onClick={onNavigate}>
      <span className="reverb-menu-icon" aria-hidden="true">
        <Icon size={16} strokeWidth={1.8} />
      </span>
      <span className="reverb-menu-copy">
        <span className="reverb-menu-title">{title}</span>
        <span className="reverb-menu-description">{item.description}</span>
      </span>
    </Link>
  );
}

export default function ReverbNavbar() {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState(null);
  const navRef = useRef(null);
  const menuTriggerRefs = useRef({});
  const mobileTriggerRef = useRef(null);
  const closeTimerRef = useRef(null);

  const navigationGroups = DASHBOARD_NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessRoute(role, item.href)),
  })).filter((group) => group.items.length > 0);

  const displayName = user?.name || 'User';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const cancelScheduledClose = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeMenus = useCallback(() => {
    cancelScheduledClose();
    setMenuOpen(null);
    setMobileOpen(false);
    setMobileSection(null);
  }, [cancelScheduledClose]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const scheduleClose = () => {
    cancelScheduledClose();
    closeTimerRef.current = setTimeout(() => {
      if (navRef.current?.contains(document.activeElement)) {
        closeTimerRef.current = null;
        return;
      }
      setMenuOpen(null);
      closeTimerRef.current = null;
    }, 150);
  };

  const renderMobileSection = (group) => {
    const expanded = mobileSection === group.label;
    const panelId = `mobile-${group.id}-panel`;

    return (
      <section className="reverb-mobile-section" key={group.id}>
        <button
          type="button"
          className="reverb-mobile-accordion-trigger"
          aria-expanded={expanded}
          aria-controls={expanded ? panelId : undefined}
          onClick={() => setMobileSection(expanded ? null : group.label)}
        >
          {group.label}
          <ChevronDown className={expanded ? 'is-open' : ''} size={16} aria-hidden="true" />
        </button>
        {expanded && (
          <div className="reverb-mobile-accordion-panel" id={panelId}>
            {group.items.map((item) => (
              <MenuItem
                key={item.href}
                item={item}
                role={role}
                onNavigate={closeMenus}
              />
            ))}
          </div>
        )}
      </section>
    );
  };

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (!navRef.current?.contains(event.target)) closeMenus();
    };

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape' || (!menuOpen && !mobileOpen)) return;
      event.preventDefault();
      closeMenus();
      (mobileOpen ? mobileTriggerRef.current : menuTriggerRefs.current[menuOpen])?.focus();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      cancelScheduledClose();
    };
  }, [menuOpen, mobileOpen, closeMenus, cancelScheduledClose]);

  useEffect(() => {
    const handleResize = () => {
      if (window.matchMedia('(max-width: 1023px)').matches) {
        setMenuOpen(null);
      } else {
        setMobileOpen(false);
        setMobileSection(null);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <header className="reverb-header">
      <div
        className="reverb-nav-shell"
        ref={navRef}
        onMouseLeave={scheduleClose}
        onMouseEnter={cancelScheduledClose}
      >
        <div className="reverb-navbar">
          <Link
            to="/dashboard"
            className="reverb-brand"
            aria-label="Dharti Agri dashboard"
            onMouseEnter={() => setMenuOpen(null)}
          >
            <span
              className="reverb-logo-tile"
              aria-hidden="true"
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

          <nav className="reverb-desktop-nav" aria-label="Main navigation">
            <NavLink
              to="/dashboard"
              className={({ isActive }) => `reverb-nav-link ${isActive ? 'is-active' : ''}`}
              onMouseEnter={() => setMenuOpen(null)}
            >
              <LayoutDashboard size={15} aria-hidden="true" />
              Dashboard
            </NavLink>
            {navigationGroups.map((group) => {
              const expanded = menuOpen === group.id;
              const menuId = `reverb-${group.id}-menu`;
              return (
                <div className="reverb-nav-dropdown" key={group.id}>
                  <button
                    ref={(element) => {
                      menuTriggerRefs.current[group.id] = element;
                    }}
                    type="button"
                    className={`reverb-nav-trigger ${expanded ? 'is-active' : ''}`}
                    aria-expanded={expanded}
                    aria-controls={expanded ? menuId : undefined}
                    onMouseEnter={() => setMenuOpen(group.id)}
                    onClick={() => setMenuOpen(group.id)}
                  >
                    {group.label}
                    <ChevronDown
                      size={14}
                      className={expanded ? 'is-open' : ''}
                      aria-hidden="true"
                    />
                  </button>
                  {expanded && (
                    <div
                      className="reverb-group-menu"
                      id={menuId}
                      aria-label={`${group.label} menu`}
                      onMouseEnter={cancelScheduledClose}
                    >
                      <p className="reverb-column-label">{group.label}</p>
                      <div className="reverb-menu-list">
                        {group.items.map((item) => (
                          <MenuItem
                            key={item.href}
                            item={item}
                            role={role}
                            onNavigate={closeMenus}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="reverb-nav-actions">
            <div className="reverb-account">
              <span className="reverb-avatar" aria-hidden="true">{initials}</span>
              <span className="reverb-account-info">
                <span className="reverb-account-name">{displayName}</span>
                <span className="reverb-role-pill">{role || 'guest'}</span>
              </span>
            </div>
            <button type="button" className="reverb-logout" onClick={handleLogout}>
              <LogOut size={15} aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>

          <button
            ref={mobileTriggerRef}
            type="button"
            className="reverb-mobile-toggle"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? 'reverb-mobile-menu' : undefined}
            onClick={() => {
              setMobileOpen((current) => !current);
              setMobileSection(null);
            }}
          >
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>

        {mobileOpen && (
          <div className="reverb-mobile-menu" id="reverb-mobile-menu">
            <NavLink
              to="/dashboard"
              className="reverb-mobile-simple-link"
              onClick={closeMenus}
            >
              Dashboard
            </NavLink>
            {navigationGroups.map(renderMobileSection)}
            <div className="reverb-mobile-actions">
              <div className="reverb-account">
                <span className="reverb-avatar" aria-hidden="true">{initials}</span>
                <span className="reverb-account-info">
                  <span className="reverb-account-name">{displayName}</span>
                  <span className="reverb-role-pill">{role || 'guest'}</span>
                </span>
              </div>
              <button type="button" className="reverb-logout" onClick={handleLogout}>
                <LogOut size={15} aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
