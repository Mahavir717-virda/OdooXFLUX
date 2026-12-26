import { Plus, Hammer } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'rentalId', label: 'Rental #' },
  { key: 'toolName', label: 'Tool / Implement' },
  { key: 'farmer', label: 'Farmer' },
  { key: 'issueDate', label: 'Issue Date' },
  { key: 'returnDate', label: 'Return Date' },
  { key: 'dailyRate', label: 'Rate / Day' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function ToolRentals() {
  return (
    <div className="page">
      <PageHeader
        title="Tool Rentals"
        description="Manage smaller implements, sprayers, attachments, and hand-tool checkouts."
        apiEndpoint={endpoints.toolRentals}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Issue Tool
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchTool"
              placeholder="Search tool name or farmer..."
              className="filter-search"
              disabled
            />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={['Available', 'Rented', 'Overdue', 'Completed']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={Hammer}
          emptyTitle="No tool rentals found"
          emptyDescription="Tool rental records will load here once connected to the backend API."
        />
      </section>
    </div>
  );
}
