import { CalendarDays, Filter } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'timeSlot', label: 'Time Slot' },
  { key: 'equipment', label: 'Equipment' },
  { key: 'operator', label: 'Operator' },
  { key: 'farmer', label: 'Farmer' },
  { key: 'village', label: 'Village' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Scheduling() {
  return (
    <div className="page">
      <PageHeader
        title="Schedule"
        description="Coordinate daily and weekly machine allocations and operator dispatches."
        apiEndpoint={endpoints.schedule}
        actions={
          <Button variant="outline" icon={Filter} disabled>
            Filter View
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField name="scheduleDate" type="date" disabled />
            <InputField
              name="viewMode"
              as="select"
              options={['Day View', 'Week View', 'Month View']}
              disabled
            />
            <InputField
              name="operatorFilter"
              as="select"
              placeholder="All Operators"
              options={[]}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={CalendarDays}
          emptyTitle="No scheduled jobs"
          emptyDescription="Dispatch schedules will load here once connected to the scheduling API."
        />
      </section>
    </div>
  );
}
