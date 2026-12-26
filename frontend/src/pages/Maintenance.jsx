import { Plus, Wrench } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'ticketNo', label: 'Ticket #' },
  { key: 'equipment', label: 'Equipment' },
  { key: 'serviceType', label: 'Service Type' },
  { key: 'serviceDate', label: 'Date' },
  { key: 'vendor', label: 'Workshop / Vendor' },
  { key: 'cost', label: 'Cost' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Maintenance() {
  return (
    <div className="page">
      <PageHeader
        title="Maintenance"
        description="Track routine servicing, part replacements, breakdowns, and repair costs."
        apiEndpoint={endpoints.maintenance}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Add Service Log
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchMaintenance"
              placeholder="Search ticket # or equipment..."
              className="filter-search"
              disabled
            />
            <InputField
              name="serviceType"
              as="select"
              placeholder="All Types"
              options={['Preventive', 'Repair', 'Inspection', 'Oil Change']}
              disabled
            />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={['Pending', 'In Progress', 'Completed']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={Wrench}
          emptyTitle="No maintenance records"
          emptyDescription="Service and repair history will load here once connected to the maintenance API."
        />
      </section>
    </div>
  );
}
