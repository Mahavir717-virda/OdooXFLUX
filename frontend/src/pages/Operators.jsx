import { Plus, UserCog } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'operatorId', label: 'Operator ID' },
  { key: 'name', label: 'Name' },
  { key: 'phone', label: 'Phone' },
  { key: 'licenseNo', label: 'License No.' },
  { key: 'skills', label: 'Equipment Skills' },
  {
    key: 'status',
    label: 'Availability',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Operators() {
  return (
    <div className="page">
      <PageHeader
        title="Operators"
        description="Manage equipment drivers, license details, skills, and availability."
        apiEndpoint={endpoints.operators}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Add Operator
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchOperator"
              placeholder="Search operator name or phone..."
              className="filter-search"
              disabled
            />
            <InputField
              name="availabilityFilter"
              as="select"
              placeholder="All Availability"
              options={['Available', 'Assigned', 'Inactive']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={UserCog}
          emptyTitle="No operators found"
          emptyDescription="Operator records will load from the backend API once connected."
        />
      </section>
    </div>
  );
}
