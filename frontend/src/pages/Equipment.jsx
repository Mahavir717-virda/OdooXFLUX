import { Plus, Tractor } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'code', label: 'Asset Code' },
  { key: 'name', label: 'Equipment Name' },
  { key: 'category', label: 'Category' },
  { key: 'model', label: 'Model / HP' },
  { key: 'hourlyRate', label: 'Rate / Hour' },
  { key: 'acreRate', label: 'Rate / Acre' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Equipment() {
  return (
    <div className="page">
      <PageHeader
        title="Equipment"
        description="Track tractors, rotavators, harvesters, seed drills, and rental rates."
        apiEndpoint={endpoints.equipment}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Add Equipment
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchEquipment"
              placeholder="Search by name, code, or model..."
              className="filter-search"
              disabled
            />
            <InputField
              name="categoryFilter"
              as="select"
              placeholder="All Categories"
              options={['Tractor', 'Harvester', 'Rotavator', 'Seed Drill', 'Sprayer', 'Trailer']}
              disabled
            />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={['Available', 'Rented', 'Maintenance', 'Inactive']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={Tractor}
          emptyTitle="No equipment listed"
          emptyDescription="Machinery inventory and availability will appear here once connected to the API."
        />
      </section>
    </div>
  );
}
