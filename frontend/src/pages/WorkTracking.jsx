import { Plus, Timer } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'bookingNo', label: 'Booking #' },
  { key: 'equipment', label: 'Equipment' },
  { key: 'operator', label: 'Operator' },
  { key: 'startMeter', label: 'Start Meter' },
  { key: 'endMeter', label: 'End Meter' },
  { key: 'hoursWorked', label: 'Hours' },
  { key: 'acresCovered', label: 'Acres' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function WorkTracking() {
  return (
    <div className="page">
      <PageHeader
        title="Work Tracking"
        description="Log machine operating hours, meter readings, and acres covered per booking."
        apiEndpoint={endpoints.workTracking}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Log Work Entry
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchWork"
              placeholder="Search booking # or equipment..."
              className="filter-search"
              disabled
            />
            <InputField name="workDate" type="date" disabled />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={['In Progress', 'Completed']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={Timer}
          emptyTitle="No work logs recorded"
          emptyDescription="Field job logs will appear here once connected to the work tracking API."
        />
      </section>
    </div>
  );
}
