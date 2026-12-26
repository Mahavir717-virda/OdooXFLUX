import { Plus, MapPin } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Village Name' },
  { key: 'taluka', label: 'Taluka / Block' },
  { key: 'district', label: 'District' },
  { key: 'distanceKm', label: 'Distance (km)' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Villages() {
  return (
    <div className="page">
      <PageHeader
        title="Villages"
        description="Maintain service villages, districts, and travel distance for transport charges."
        apiEndpoint={endpoints.villages}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Add Village
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchVillage"
              placeholder="Search village or district..."
              className="filter-search"
              disabled
            />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={['Active', 'Inactive']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={MapPin}
          emptyTitle="No villages found"
          emptyDescription="Service village records will load from the backend API once connected."
        />
      </section>
    </div>
  );
}
