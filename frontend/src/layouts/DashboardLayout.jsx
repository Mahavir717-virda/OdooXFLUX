import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';

const ROUTE_META = {
  '/dashboard': {
    title: 'Dashboard',
    subtitle: 'Overview of Dharti Agri Rentals operations',
  },
  '/': {
    title: 'Dashboard',
    subtitle: 'Overview of Dharti Agri Rentals operations',
  },
  '/farmers': {
    title: 'Farmers',
    subtitle: 'Manage registered farmers and land details',
  },
  '/villages': {
    title: 'Villages',
    subtitle: 'Service villages, zones, and coverage',
  },
  '/equipment': {
    title: 'Equipment',
    subtitle: 'Tractors, harvesters, and agricultural machinery',
  },
  '/operators': {
    title: 'Operators',
    subtitle: 'Machine operators and availability',
  },
  '/bookings': {
    title: 'Bookings',
    subtitle: 'Equipment rental requests and allocations',
  },
  '/schedule': {
    title: 'Schedule',
    subtitle: 'Daily and weekly job dispatch board',
  },
  '/work-tracking': {
    title: 'Work Tracking',
    subtitle: 'Field hours, acres covered, and task progress',
  },
  '/tool-rentals': {
    title: 'Tool Rentals',
    subtitle: 'Smaller implements, attachments, and hand tools',
  },
  '/maintenance': {
    title: 'Maintenance',
    subtitle: 'Preventive service logs and repairs',
  },
  '/fuel-records': {
    title: 'Fuel Records',
    subtitle: 'Diesel usage, refills, and mileage tracking',
  },
  '/invoices': {
    title: 'Invoices',
    subtitle: 'Customer billing statements and dues',
  },
  '/payments': {
    title: 'Payments',
    subtitle: 'Payment receipts and collection history',
  },
  '/reports': {
    title: 'Reports',
    subtitle: 'Utilization, revenue, and operational summaries',
  },
  '/settings': {
    title: 'Settings',
    subtitle: 'Business profile, API endpoint, and preferences',
  },
};

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();
  const meta = ROUTE_META[pathname] || {
    title: 'Dharti Agri Rentals',
    subtitle: 'Equipment Rental Management System',
  };

  return (
    <div className="app-shell">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-main">
        <Navbar
          title={meta.title}
          subtitle={meta.subtitle}
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
