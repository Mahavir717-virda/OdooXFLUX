import { Plus, CreditCard } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import StatusBadge from '../components/StatusBadge';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'receiptNo', label: 'Receipt #' },
  { key: 'invoiceNo', label: 'Invoice #' },
  { key: 'farmer', label: 'Farmer' },
  { key: 'paymentDate', label: 'Date' },
  { key: 'method', label: 'Method' },
  { key: 'amount', label: 'Amount Paid' },
  {
    key: 'status',
    label: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export default function Payments() {
  return (
    <div className="page">
      <PageHeader
        title="Payments"
        description="Record cash, UPI, and bank transfer collections against farmer invoices."
        apiEndpoint={endpoints.payments}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Record Payment
          </Button>
        }
      />

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchPayment"
              placeholder="Search receipt #, invoice #, or farmer..."
              className="filter-search"
              disabled
            />
            <InputField
              name="methodFilter"
              as="select"
              placeholder="All Methods"
              options={['Cash', 'UPI', 'Bank Transfer', 'Cheque']}
              disabled
            />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={CreditCard}
          emptyTitle="No payment records"
          emptyDescription="Collected payments will appear here once connected to the payments API."
        />
      </section>
    </div>
  );
}
