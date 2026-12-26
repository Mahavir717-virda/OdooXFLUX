import { useCallback, useEffect, useMemo, useState } from 'react';
import { CreditCard, Plus, RefreshCw } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { billingApi, paymentsApi } from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
}

function money(val) {
  const num = Number(val ?? 0);
  return Number.isNaN(num) ? '₹0.00' : `₹${num.toFixed(2)}`;
}

const EMPTY_FORM = {
  invoice_id: '',
  amount: '',
  payment_method: 'cash',
  transaction_reference: '',
  payment_date: '',
};

export default function Payments() {
  const [activeTab, setActiveTab] = useState('history');
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [dues, setDues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [payList, invList, dueList] = await Promise.all([
        paymentsApi.list(),
        billingApi.list().catch(() => []),
        paymentsApi.getOutstandingDues().catch(() => []),
      ]);
      setPayments(payList);
      setInvoices(invList);
      setDues(dueList);
    } catch (err) {
      setError(err?.message || 'Failed to load payment records.');
      setPayments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      paymentsApi.list(),
      billingApi.list().catch(() => []),
      paymentsApi.getOutstandingDues().catch(() => []),
    ])
      .then(([payList, invList, dueList]) => {
        if (!active) return;
        setPayments(payList);
        setInvoices(invList);
        setDues(dueList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load payment records.');
        setPayments([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const partialInvoices = useMemo(
    () =>
      invoices.filter((inv) => String(inv.status || '').toLowerCase() === 'partial'),
    [invoices]
  );
  const paidInvoices = useMemo(
    () =>
      invoices.filter((inv) => String(inv.status || '').toLowerCase() === 'paid'),
    [invoices]
  );
  const unpaidInvoices = useMemo(
    () =>
      invoices.filter((inv) => {
        const s = String(inv.status || '').toLowerCase();
        return s === 'unpaid' || s === 'overdue';
      }),
    [invoices]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.invoice_id) errors.invoice_id = 'Select an invoice.';
    if (form.amount === '' || Number(form.amount) <= 0) {
      errors.amount = 'Enter a payment amount greater than 0.';
    }
    if (!form.payment_date) errors.payment_date = 'Select payment date.';
    if (String(form.payment_method).toLowerCase() === 'upi' && !form.transaction_reference.trim()) {
      errors.transaction_reference = 'Transaction ID is required for UPI payments.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');
    try {
      await paymentsApi.create({
        invoice_id: form.invoice_id,
        amount: Number(form.amount),
        payment_method: form.payment_method,
        transaction_reference: form.transaction_reference.trim() || undefined,
        payment_date: form.payment_date,
      });
      setSuccess('Payment recorded and invoice balances refreshed.');
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const openInvoiceOptions = invoices
    .filter((inv) => String(inv.status || '').toLowerCase() !== 'paid')
    .map((inv) => {
      const num = inv.invoice_number || inv.invoiceNo || `#${getId(inv)}`;
      const balance =
        inv.balance_amount ??
        inv.outstanding_amount ??
        Number(inv.total_amount ?? inv.total ?? 0) -
          Number(inv.paid_amount ?? inv.amount_paid ?? 0);
      return {
        value: String(getId(inv)),
        label: `${num} — ${inv.farmer_name || 'Farmer'} (Due: ₹${Number(balance).toFixed(2)})`,
      };
    });

  const paymentColumns = [
    {
      key: 'receipt',
      label: 'Receipt #',
      render: (row) => row.receipt_number || row.receiptNo || `#${getId(row)}`,
    },
    {
      key: 'invoice',
      label: 'Invoice #',
      render: (row) => row.invoice_number || row.invoiceNo || row.invoice_id || '—',
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'payment_method',
      label: 'Method',
      render: (row) => String(row.payment_method || row.method || '—').toUpperCase(),
    },
    {
      key: 'transaction_reference',
      label: 'Reference',
      render: (row) => row.transaction_reference || '—',
    },
    {
      key: 'payment_date',
      label: 'Date',
      render: (row) =>
        row.payment_date ? String(row.payment_date).slice(0, 10) : '—',
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (row) => money(row.amount),
    },
  ];

  const invoiceColumns = [
    {
      key: 'invoice_number',
      label: 'Invoice #',
      render: (row) => row.invoice_number || row.invoiceNo || `#${getId(row)}`,
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'total_amount',
      label: 'Total',
      render: (row) => money(row.total_amount ?? row.total),
    },
    {
      key: 'paid_amount',
      label: 'Paid',
      render: (row) => money(row.paid_amount ?? row.amount_paid ?? 0),
    },
    {
      key: 'balance',
      label: 'Outstanding',
      render: (row) => {
        const balance =
          row.balance_amount ??
          row.outstanding_amount ??
          Number(row.total_amount ?? row.total ?? 0) -
            Number(row.paid_amount ?? row.amount_paid ?? 0);
        return money(balance);
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Unpaid'} />,
    },
  ];

  const dueColumns = [
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.name || '—',
    },
    {
      key: 'village',
      label: 'Village',
      render: (row) => row.village_name || '—',
    },
    {
      key: 'unpaid_invoices',
      label: 'Open Invoices',
      render: (row) => row.unpaid_invoices ?? row.invoice_count ?? '—',
    },
    {
      key: 'outstanding_amount',
      label: 'Total Due',
      render: (row) => money(row.outstanding_amount ?? row.total_due),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Payments"
        description="Record cash and UPI collections, inspect partial payments, and track farmer dues."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadData} disabled={loading}>
              Refresh
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => {
                setForm({
                  ...EMPTY_FORM,
                  payment_date: new Date().toISOString().slice(0, 10),
                });
                setFieldErrors({});
                setFormError('');
                setFormOpen(true);
              }}
            >
              Record Payment
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      <div className="tabs" role="tablist">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          Payment History ({payments.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'partial' ? 'active' : ''}`}
          onClick={() => setActiveTab('partial')}
        >
          Partial ({partialInvoices.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'paid' ? 'active' : ''}`}
          onClick={() => setActiveTab('paid')}
        >
          Fully Paid ({paidInvoices.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'unpaid' ? 'active' : ''}`}
          onClick={() => setActiveTab('unpaid')}
        >
          Unpaid ({unpaidInvoices.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'dues' ? 'active' : ''}`}
          onClick={() => setActiveTab('dues')}
        >
          Outstanding Dues ({dues.length})
        </button>
      </div>

      <section className="card">
        {activeTab === 'history' && (
          <DataTable
            columns={paymentColumns}
            rows={payments}
            loading={loading}
            emptyIcon={CreditCard}
            emptyTitle="No payment history"
            emptyDescription="Recorded cash and UPI collections will appear here."
          />
        )}
        {activeTab === 'partial' && (
          <DataTable
            columns={invoiceColumns}
            rows={partialInvoices}
            loading={loading}
            emptyIcon={CreditCard}
            emptyTitle="No partially paid invoices"
          />
        )}
        {activeTab === 'paid' && (
          <DataTable
            columns={invoiceColumns}
            rows={paidInvoices}
            loading={loading}
            emptyIcon={CreditCard}
            emptyTitle="No fully paid invoices"
          />
        )}
        {activeTab === 'unpaid' && (
          <DataTable
            columns={invoiceColumns}
            rows={unpaidInvoices}
            loading={loading}
            emptyIcon={CreditCard}
            emptyTitle="No unpaid invoices"
          />
        )}
        {activeTab === 'dues' && (
          <DataTable
            columns={dueColumns}
            rows={dues}
            loading={loading}
            emptyIcon={CreditCard}
            emptyTitle="No outstanding farmer dues"
          />
        )}
      </section>

      <Modal
        isOpen={formOpen}
        title="Record Payment"
        subtitle="Invoice balances refresh from the backend immediately after saving."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="payment-form" variant="primary" disabled={submitting}>
              {submitting ? 'Recording...' : 'Save Payment'}
            </Button>
          </>
        }
      >
        <form id="payment-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Invoice"
              name="invoice_id"
              as="select"
              placeholder="Select invoice"
              options={openInvoiceOptions}
              value={form.invoice_id}
              onChange={(e) => setForm((p) => ({ ...p, invoice_id: e.target.value }))}
              error={fieldErrors.invoice_id}
              required
              fullWidth
              disabled={submitting}
            />
            <InputField
              label="Amount (₹)"
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
              error={fieldErrors.amount}
              required
              disabled={submitting}
            />
            <InputField
              label="Payment Method"
              name="payment_method"
              as="select"
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'upi', label: 'UPI' },
              ]}
              value={form.payment_method}
              onChange={(e) => setForm((p) => ({ ...p, payment_method: e.target.value }))}
              required
              disabled={submitting}
            />
            <InputField
              label="Transaction Reference"
              name="transaction_reference"
              value={form.transaction_reference}
              onChange={(e) =>
                setForm((p) => ({ ...p, transaction_reference: e.target.value }))
              }
              error={fieldErrors.transaction_reference}
              placeholder="UPI ref / receipt note"
              disabled={submitting}
            />
            <InputField
              label="Payment Date"
              name="payment_date"
              type="date"
              value={form.payment_date}
              onChange={(e) => setForm((p) => ({ ...p, payment_date: e.target.value }))}
              error={fieldErrors.payment_date}
              required
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
