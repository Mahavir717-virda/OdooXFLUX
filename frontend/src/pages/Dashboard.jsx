import {
  Tractor,
  Users,
  ClipboardList,
  IndianRupee,
  Wrench,
  CalendarDays,
  Plus,
  RefreshCw,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import DashboardCard from '../components/DashboardCard';
import DataTable from '../components/DataTable';
import Button from '../components/Button';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const RECENT_BOOKINGS_COLUMNS = [
  { key: 'bookingId', label: 'Booking ID' },
  { key: 'farmer', label: 'Farmer' },
  { key: 'village', label: 'Village' },
  { key: 'equipment', label: 'Equipment' },
  { key: 'date', label: 'Scheduled Date' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

const UPCOMING_MAINTENANCE_COLUMNS = [
  { key: 'equipment', label: 'Equipment' },
  { key: 'serviceType', label: 'Service Type' },
  { key: 'dueDate', label: 'Due Date' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Dashboard() {
  return (
    <div className="page">
      <PageHeader
        title="Dashboard Overview"
        description="Monitor fleet availability, active rentals, upcoming schedules, and collections."
        apiEndpoint={endpoints.dashboard}
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} disabled>
              Refresh
            </Button>
            <Button variant="primary" icon={Plus} disabled>
              New Booking
            </Button>
          </>
        }
      />

      <div className="stats-grid">
        <DashboardCard
          title="Total Equipment"
          value="—"
          helper="Connected to fleet API"
          icon={Tractor}
        />
        <DashboardCard
          title="Registered Farmers"
          value="—"
          helper="Connected to farmers API"
          icon={Users}
        />
        <DashboardCard
          title="Active Bookings"
          value="—"
          helper="Scheduled & in-progress jobs"
          icon={ClipboardList}
        />
        <DashboardCard
          title="Monthly Revenue"
          value="—"
          helper="Based on paid invoices"
          icon={IndianRupee}
        />
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Recent Bookings</h3>
              <p className="card-subtitle">Latest equipment rental requests</p>
            </div>
            <StatusBadge status="Awaiting API" variant="neutral" />
          </div>
          <DataTable
            columns={RECENT_BOOKINGS_COLUMNS}
            rows={[]}
            emptyIcon={CalendarDays}
            emptyTitle="No bookings loaded"
            emptyDescription="Recent farmer bookings will appear here once connected to the backend."
          />
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Maintenance Due</h3>
              <p className="card-subtitle">Upcoming preventive service items</p>
            </div>
            <StatusBadge status="Awaiting API" variant="neutral" />
          </div>
          <DataTable
            columns={UPCOMING_MAINTENANCE_COLUMNS}
            rows={[]}
            emptyIcon={Wrench}
            emptyTitle="No maintenance alerts"
            emptyDescription="Scheduled equipment servicing records will appear here once connected."
          />
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Fleet Status Summary</h3>
            <p className="card-subtitle">Status badge legend used across the dashboard</p>
          </div>
        </div>
        <div className="card-body">
          <div className="grid-3">
            <div className="legend-item">
              <span>Available</span>
              <StatusBadge status="Available" />
            </div>
            <div className="legend-item">
              <span>Rented / Assigned</span>
              <StatusBadge status="Rented" />
            </div>
            <div className="legend-item">
              <span>Under Maintenance</span>
              <StatusBadge status="Maintenance" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
