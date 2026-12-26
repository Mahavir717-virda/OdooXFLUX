import { useRef } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  Tractor,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canAccessRoute } from '../config/roles';

const DOCK_ITEMS = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Farmers', path: '/farmers', icon: Users },
  { label: 'Equipment', path: '/equipment', icon: Tractor },
  { label: 'Bookings', path: '/bookings', icon: ClipboardList },
  { label: 'Schedule', path: '/schedule', icon: CalendarDays },
  { label: 'Invoices', path: '/invoices', icon: FileText },
  { label: 'Payments', path: '/payments', icon: CreditCard },
  { label: 'Reports', path: '/reports', icon: BarChart3 },
];

export default function BottomDock() {
  const { role } = useAuth();
  const dockRef = useRef(null);

  const visibleItems = DOCK_ITEMS.filter((item) => canAccessRoute(role, item.path));
  if (!visibleItems.length) return null;

  const applyZoom = (clientX) => {
    const dock = dockRef.current;
    if (!dock) return;
    Array.from(dock.children).forEach((el) => {
      if (clientX === null) {
        el.style.setProperty('--f', '0');
        return;
      }
      const rect = el.getBoundingClientRect();
      const distance = Math.abs(clientX - rect.left - rect.width / 2);
      const factor = Math.max(0, 1 - distance / 110);
      el.style.setProperty('--f', factor.toFixed(3));
    });
  };

  return (
    <nav
      ref={dockRef}
      id="dock"
      aria-label="Quick navigation dock"
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') applyZoom(e.clientX);
      }}
      onPointerLeave={() => applyZoom(null)}
    >
      {visibleItems.map(({ label, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/dashboard'}
          data-tip={label}
          aria-label={label}
          className={({ isActive }) => (isActive ? 'on' : '')}
        >
          <Icon aria-hidden="true" />
        </NavLink>
      ))}
    </nav>
  );
}
