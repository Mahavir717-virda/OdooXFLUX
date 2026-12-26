import { Plus, ClipboardList } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'bookingNo', label: 'Booking #' },
  { key: 'farmer', label: 'Farmer' },
  { key: 'village', label: 'Village' },
  { key: 'equipment', label: 'Equipment' },
  { key: 'operator', label: 'Operator' },
  { key: 'bookingDate', label: 'Date' },
  { key: 'billingType', label: 'Billing Basis' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Bookings() {
  return (
    <div className="page">
      <PageHeader
        title="Bookings"
        description="Create and track farmer equipment rental bookings."
        apiEndpoint={endpoints.bookings}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            New Booking
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchBooking"
              placeholder="Search booking # or farmer..."
              className="filter-search"
              disabled
            />
            <InputField
              name="bookingDate"
              type="date"
              disabled
            />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={['Pending', 'Scheduled', 'In Progress', 'Completed', 'Cancelled']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={ClipboardList}
          emptyTitle="No bookings available"
          emptyDescription="Rental requests will appear here once connected to the bookings API."
        />
      </section>
    </div>
  );
}
