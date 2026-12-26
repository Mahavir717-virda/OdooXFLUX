import { Plus, FileText } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'invoiceNo', label: 'Invoice #' },
  { key: 'farmer', label: 'Farmer' },
  { key: 'bookingNo', label: 'Booking #' },
  { key: 'issueDate', label: 'Issue Date' },
  { key: 'dueDate', label: 'Due Date' },
  { key: 'amount', label: 'Amount' },
  {
    key: 'status',
    label: 'Payment Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Billing() {
  return (
    <div className="page">
      <PageHeader
        title="Invoices"
        description="Generate, review, and track farmer billing statements."
        apiEndpoint={endpoints.invoices}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Create Invoice
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchInvoice"
              placeholder="Search invoice # or farmer..."
              className="filter-search"
              disabled
            />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={['Draft', 'Unpaid', 'Partial', 'Paid', 'Overdue']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={FileText}
          emptyTitle="No invoices generated"
          emptyDescription="Billing statements will load here once connected to the invoices API."
        />
      </section>
    </div>
  );
}
