import { Plus, Users } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'farmerId', label: 'Farmer ID' },
  { key: 'name', label: 'Full Name' },
  { key: 'phone', label: 'Phone' },
  { key: 'village', label: 'Village' },
  { key: 'landArea', label: 'Land Area (Acres)' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Farmers() {
  return (
    <div className="page">
      <PageHeader
        title="Farmers"
        description="Manage farmer profiles, contact numbers, village mapping, and land size."
        apiEndpoint={endpoints.farmers}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Add Farmer
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchFarmer"
              placeholder="Search by name or phone..."
              className="filter-search"
              disabled
            />
            <InputField
              name="villageFilter"
              as="select"
              placeholder="All Villages"
              options={[]}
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
          emptyIcon={Users}
          emptyTitle="No farmers found"
          emptyDescription="Farmer records will load from the backend API once connected."
        />
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Add / Edit Farmer Form Layout</h3>
            <p className="card-subtitle">Form fields ready for API integration</p>
          </div>
        </div>
        <div className="card-body">
          <div className="form-grid">
            <InputField label="Full Name" name="name" placeholder="Enter farmer name" required disabled />
            <InputField label="Phone Number" name="phone" type="tel" placeholder="+91 00000 00000" required disabled />
            <InputField label="Village" name="village" as="select" placeholder="Select village" options={[]} required disabled />
            <InputField label="Total Land Area (Acres)" name="landArea" type="number" placeholder="0.0" disabled />
            <InputField label="Address / Landmark" name="address" as="textarea" placeholder="Field or residence address" fullWidth disabled />
          </div>
          <div className="form-footer">
            <Button variant="outline" disabled>Cancel</Button>
            <Button variant="primary" disabled>Save Farmer (API Required)</Button>
          </div>
        </div>
      </section>
    </div>
  );
}
