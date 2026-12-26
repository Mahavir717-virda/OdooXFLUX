import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Plus, RefreshCw } from 'lucide-react';
import DataTable from './DataTable';
import Button from './Button';
import InputField from './InputField';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { ErrorBanner, SuccessBanner } from './StateMessage';
import { emisApi, equipmentApi } from '../services/api';

const EMPTY_FORM = {
  equipment_id: '',
  lender_name: '',
  loan_reference: '',
  original_loan_amount: '',
  total_installments: '',
  emi_amount: '',
  principal_amount: '',
  interest_amount: '',
  due_date: '',
};

export default function EmiPanel() {
  const [emis, setEmis] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [eList, eqList] = await Promise.all([
        emisApi.list(),
        equipmentApi.list().catch(() => []),
      ]);
      setEmis(eList);
      setEquipment(eqList);
    } catch (err) {
      setError(err?.message || 'Failed to load EMIs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([emisApi.list(), equipmentApi.list().catch(() => [])])
      .then(([eList, eqList]) => {
        if (!active) return;
        setEmis(eList);
        setEquipment(eqList);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Failed to load EMIs.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.equipment_id || !form.emi_amount || !form.due_date) {
      setFormError('Equipment, amount, and due date are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await emisApi.create(form);
      setSuccess('EMI recorded.');
      setOpen(false);
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setFormError(err?.message || 'Failed to save EMI.');
    } finally {
      setSaving(false);
    }
  };

  const handlePay = async (id) => {
    setError('');
    setSuccess('');
    try {
      await emisApi.pay(id);
      setSuccess('EMI marked as paid.');
      await load();
    } catch (err) {
      setError(err?.message || 'Failed to mark EMI paid.');
    }
  };

  const columns = [
    { key: 'equipment_name', label: 'Machine' },
    { key: 'lender_name', label: 'Lender', render: (r) => r.lender_name || '—' },
    {
      key: 'emi_amount',
      label: 'Amount',
      render: (r) => `₹${Number(r.emi_amount || 0).toFixed(2)}`,
    },
    {
      key: 'due_date',
      label: 'Due Date',
      render: (r) => (r.due_date ? String(r.due_date).slice(0, 10) : '—'),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status || 'pending'} />,
    },
    {
      key: 'actions',
      label: 'Action',
      render: (r) =>
        String(r.status).toLowerCase() !== 'paid' ? (
          <Button variant="primary" size="sm" icon={CreditCard} onClick={() => handlePay(r.id)}>
            Mark Paid
          </Button>
        ) : (
          r.paid_date ? String(r.paid_date).slice(0, 10) : 'Paid'
        ),
    },
  ];

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">Tractor Loan EMIs</h3>
          <p className="card-subtitle">Track upcoming and paid equipment loan installments</p>
        </div>
        <div className="filter-bar">
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={load} disabled={loading}>
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => {
              setForm(EMPTY_FORM);
              setFormError('');
              setOpen(true);
            }}
          >
            Add EMI
          </Button>
        </div>
      </div>

      {success && (
        <div style={{ padding: '12px 20px 0' }}>
          <SuccessBanner message={success} onClose={() => setSuccess('')} />
        </div>
      )}
      {error && !loading && (
        <div style={{ padding: '12px 20px 0' }}>
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      <DataTable
        columns={columns}
        rows={emis}
        loading={loading}
        emptyIcon={CreditCard}
        emptyTitle="No loan EMIs tracked"
        emptyDescription="Add tractor or harvester loan EMIs to monitor due dates."
      />

      <Modal
        isOpen={open}
        title="Add Tractor Loan EMI"
        onClose={() => !saving && setOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="emi-form" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save EMI'}
            </Button>
          </>
        }
      >
        <form id="emi-form" onSubmit={handleCreate} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Equipment"
              name="equipment_id"
              as="select"
              placeholder="Select machine"
              options={equipment.map((eq) => ({ value: String(eq.id), label: eq.name }))}
              value={form.equipment_id}
              onChange={(e) => setForm((p) => ({ ...p, equipment_id: e.target.value }))}
              required
              disabled={saving}
            />
            <InputField
              label="Lender / Bank"
              name="lender_name"
              value={form.lender_name}
              onChange={(e) => setForm((p) => ({ ...p, lender_name: e.target.value }))}
              placeholder="Optional bank or finance co."
              disabled={saving}
            />
            <InputField
              label="Loan Reference"
              name="loan_reference"
              value={form.loan_reference}
              onChange={(e) => setForm((p) => ({ ...p, loan_reference: e.target.value }))}
              placeholder="e.g. LN-2026-001"
              disabled={saving}
            />
            <InputField
              label="Original Loan Amount (₹)"
              name="original_loan_amount"
              type="number"
              min="0"
              step="0.01"
              value={form.original_loan_amount}
              onChange={(e) => setForm((p) => ({ ...p, original_loan_amount: e.target.value }))}
              disabled={saving}
            />
            <InputField
              label="Total Installments"
              name="total_installments"
              type="number"
              min="1"
              step="1"
              value={form.total_installments}
              onChange={(e) => setForm((p) => ({ ...p, total_installments: e.target.value }))}
              disabled={saving}
            />
            <InputField
              label="EMI Amount (₹)"
              name="emi_amount"
              type="number"
              min="1"
              step="0.01"
              value={form.emi_amount}
              onChange={(e) => setForm((p) => ({ ...p, emi_amount: e.target.value }))}
              required
              disabled={saving}
            />
            <InputField
              label="Principal Portion (₹)"
              name="principal_amount"
              type="number"
              min="0"
              step="0.01"
              value={form.principal_amount}
              onChange={(e) => setForm((p) => ({ ...p, principal_amount: e.target.value }))}
              disabled={saving}
            />
            <InputField
              label="Interest Portion (₹)"
              name="interest_amount"
              type="number"
              min="0"
              step="0.01"
              value={form.interest_amount}
              onChange={(e) => setForm((p) => ({ ...p, interest_amount: e.target.value }))}
              disabled={saving}
            />
            <InputField
              label="Due Date"
              name="due_date"
              type="date"
              value={form.due_date}
              onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))}
              required
              disabled={saving}
            />
          </div>
        </form>
      </Modal>
    </section>
  );
}
