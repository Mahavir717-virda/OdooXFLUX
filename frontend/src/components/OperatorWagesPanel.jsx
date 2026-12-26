import { useCallback, useEffect, useState } from 'react';
import { CreditCard, History, RefreshCw, UserCog } from 'lucide-react';
import DataTable from './DataTable';
import Button from './Button';
import InputField from './InputField';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { ErrorBanner, SuccessBanner } from './StateMessage';
import { wagesApi } from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
}

function money(val) {
  const num = Number(val ?? 0);
  return Number.isNaN(num) ? '₹0.00' : `₹${num.toFixed(2)}`;
}

export default function OperatorWagesPanel() {
  const [wages, setWages] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [payingWage, setPayingWage] = useState(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    payment_method: 'cash',
    payment_date: '',
    reference: '',
  });
  const [payError, setPayError] = useState('');
  const [paying, setPaying] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [wageList, histList] = await Promise.all([
        wagesApi.list(),
        wagesApi.getHistory().catch(() => []),
      ]);
      setWages(wageList);
      setHistory(histList);
    } catch (err) {
      setError(err?.message || 'Failed to load operator wages.');
      setWages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([wagesApi.list(), wagesApi.getHistory().catch(() => [])])
      .then(([wageList, histList]) => {
        if (!active) return;
        setWages(wageList);
        setHistory(histList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load operator wages.');
        setWages([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (payForm.amount === '' || Number(payForm.amount) <= 0) {
      setPayError('Enter a valid wage payment amount (> 0).');
      return;
    }
    if (!payForm.payment_date) {
      setPayError('Select payment date.');
      return;
    }
    setPaying(true);
    setPayError('');
    setSuccess('');
    try {
      await wagesApi.recordPayment(getId(payingWage), {
        amount: Number(payForm.amount),
        payment_method: payForm.payment_method,
        payment_date: payForm.payment_date,
        reference: payForm.reference.trim() || undefined,
      });
      setSuccess('Wage payment recorded.');
      setPayingWage(null);
      await loadData();
    } catch (err) {
      setPayError(err?.message || 'Failed to record wage payment.');
    } finally {
      setPaying(false);
    }
  };

  const wageColumns = [
    {
      key: 'operator',
      label: 'Operator',
      render: (row) => row.operator_name || row.operator?.name || '—',
    },
    {
      key: 'hours_worked',
      label: 'Hours Worked',
      render: (row) =>
        row.hours_worked !== undefined ? `${row.hours_worked} hrs` : '—',
    },
    {
      key: 'amount_payable',
      label: 'Amount Payable',
      render: (row) => money(row.amount_payable ?? row.total_payable),
    },
    {
      key: 'amount_paid',
      label: 'Paid',
      render: (row) => money(row.amount_paid ?? 0),
    },
    {
      key: 'status',
      label: 'Payment Status',
      render: (row) => <StatusBadge status={row.status || 'Unpaid'} />,
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) =>
        String(row.status || '').toLowerCase() !== 'paid' ? (
          <Button
            variant="primary"
            size="sm"
            icon={CreditCard}
            onClick={() => {
              setPayingWage(row);
              setPayForm({
                amount: String(
                  Number(row.amount_payable ?? row.total_payable ?? 0) -
                    Number(row.amount_paid ?? 0)
                ),
                payment_method: 'cash',
                payment_date: new Date().toISOString().slice(0, 10),
                reference: '',
              });
              setPayError('');
            }}
          >
            Pay Wage
          </Button>
        ) : (
          '—'
        ),
    },
  ];

  const historyColumns = [
    {
      key: 'operator',
      label: 'Operator',
      render: (row) => row.operator_name || '—',
    },
    {
      key: 'payment_date',
      label: 'Date',
      render: (row) =>
        row.payment_date ? String(row.payment_date).slice(0, 10) : '—',
    },
    {
      key: 'payment_method',
      label: 'Method',
      render: (row) => String(row.payment_method || '—').toUpperCase(),
    },
    { key: 'reference', label: 'Reference', render: (row) => row.reference || '—' },
    { key: 'amount', label: 'Amount', render: (row) => money(row.amount) },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Operator Wages</h3>
            <p className="card-subtitle">Hours worked, amount payable, and payout status</p>
          </div>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadData} disabled={loading}>
            Refresh
          </Button>
        </div>
        <DataTable
          columns={wageColumns}
          rows={wages}
          loading={loading}
          emptyIcon={UserCog}
          emptyTitle="No operator wage records"
          emptyDescription="Calculated operator wages from completed work will appear here."
        />
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Wage Payment History</h3>
            <p className="card-subtitle">Past disbursements to operators</p>
          </div>
        </div>
        <DataTable
          columns={historyColumns}
          rows={history}
          loading={loading}
          emptyIcon={History}
          emptyTitle="No wage payments recorded"
        />
      </section>

      <Modal
        isOpen={Boolean(payingWage)}
        title="Record Wage Payment"
        subtitle={payingWage?.operator_name || payingWage?.operator?.name}
        onClose={() => !paying && setPayingWage(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setPayingWage(null)} disabled={paying}>
              Cancel
            </Button>
            <Button type="submit" form="wage-pay-form" variant="primary" disabled={paying}>
              {paying ? 'Saving...' : 'Confirm Payment'}
            </Button>
          </>
        }
      >
        <form id="wage-pay-form" onSubmit={handlePaySubmit} noValidate>
          {payError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={payError} onClose={() => setPayError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Amount (₹)"
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              value={payForm.amount}
              onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
              required
              disabled={paying}
            />
            <InputField
              label="Method"
              name="payment_method"
              as="select"
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'UPI', label: 'UPI' },
                { value: 'bank', label: 'Bank Transfer' },
              ]}
              value={payForm.payment_method}
              onChange={(e) => setPayForm((p) => ({ ...p, payment_method: e.target.value }))}
              disabled={paying}
            />
            <InputField
              label="Payment Date"
              name="payment_date"
              type="date"
              value={payForm.payment_date}
              onChange={(e) => setPayForm((p) => ({ ...p, payment_date: e.target.value }))}
              required
              disabled={paying}
            />
            <InputField
              label="Reference (Optional)"
              name="reference"
              value={payForm.reference}
              onChange={(e) => setPayForm((p) => ({ ...p, reference: e.target.value }))}
              placeholder="UPI ref or receipt #"
              disabled={paying}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
