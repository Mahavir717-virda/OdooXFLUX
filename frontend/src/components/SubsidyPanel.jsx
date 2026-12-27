import { useCallback, useEffect, useState } from 'react';
import { Landmark, Pencil, Plus, RefreshCw } from 'lucide-react';
import DataTable from './DataTable';
import Button from './Button';
import InputField from './InputField';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { ErrorBanner, SuccessBanner } from './StateMessage';
import { equipmentApi, subsidiesApi } from '../services/api';
import { getTodayIST } from '../utils/date';

function getId(item) {
  return item?.id ?? item?._id;
}

function money(val) {
  if (val === undefined || val === null || val === '') return '—';
  const num = Number(val);
  return Number.isNaN(num) ? '—' : `₹${num.toFixed(2)}`;
}

const SUBSIDY_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'disbursed', label: 'Disbursed' },
];

const EMPTY_FORM = {
  equipment_id: '',
  purchase_amount: '',
  subsidy_percentage: '40',
  claimed_amount: '',
  application_reference: '',
  approved_amount: '',
  amount_received: '',
  claim_status: 'submitted',
  claim_date: '',
  notes: '',
};

export default function SubsidyPanel() {
  const [subsidies, setSubsidies] = useState([]);
  const [equipmentList, setEquipmentList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingClaim, setEditingClaim] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [subList, eqList] = await Promise.all([
        subsidiesApi.list(),
        equipmentApi.list().catch(() => []),
      ]);
      setSubsidies(subList);
      setEquipmentList(eqList);
    } catch (err) {
      setError(err?.message || 'Failed to load subsidy claims.');
      setSubsidies([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([subsidiesApi.list(), equipmentApi.list().catch(() => [])])
      .then(([subList, eqList]) => {
        if (!active) return;
        setSubsidies(subList);
        setEquipmentList(eqList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load subsidy claims.');
        setSubsidies([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const calcClaimPreview = (purchase, pct) => {
    const p = Number(purchase);
    const s = Number(pct);
    if (purchase !== '' && pct !== '' && !Number.isNaN(p) && !Number.isNaN(s)) {
      return ((p * s) / 100).toFixed(2);
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.equipment_id) errors.equipment_id = 'Select harvester / equipment.';
    if (form.purchase_amount === '' || Number(form.purchase_amount) <= 0) {
      errors.purchase_amount = 'Enter a valid purchase amount.';
    }
    if (
      form.subsidy_percentage === '' ||
      Number(form.subsidy_percentage) < 0 ||
      Number(form.subsidy_percentage) > 100
    ) {
      errors.subsidy_percentage = 'Enter a percentage between 0 and 100.';
    }
    if (!form.claim_date) errors.claim_date = 'Select claim date.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');
    try {
      if (editingClaim) {
        await subsidiesApi.update(getId(editingClaim), {
          status: form.claim_status,
          claimed_amount:
            form.claimed_amount !== '' ? Number(form.claimed_amount) : undefined,
          application_reference: form.application_reference.trim() || undefined,
          approved_amount:
            form.approved_amount !== '' ? Number(form.approved_amount) : undefined,
          amount_received:
            form.amount_received !== '' ? Number(form.amount_received) : undefined,
          claim_date: form.claim_date || undefined,
        });
        setSuccess('Subsidy claim updated.');
      } else {
        await subsidiesApi.create({
          equipment_id: form.equipment_id,
          purchase_amount: Number(form.purchase_amount),
          subsidy_percentage: Number(form.subsidy_percentage),
          claimed_amount:
            form.claimed_amount !== ''
              ? Number(form.claimed_amount)
              : Number(calcClaimPreview(form.purchase_amount, form.subsidy_percentage)),
          application_reference: form.application_reference.trim() || undefined,
          approved_amount:
            form.approved_amount !== '' ? Number(form.approved_amount) : undefined,
          amount_received:
            form.amount_received !== '' ? Number(form.amount_received) : undefined,
          status: form.claim_status,
          claim_status: form.claim_status,
          claim_date: form.claim_date,
          notes: form.notes.trim() || undefined,
        });
        setSuccess('Subsidy claim saved.');
      }
      setFormOpen(false);
      setEditingClaim(null);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to save subsidy claim.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'harvester',
      label: 'Harvester / Equipment',
      render: (row) => row.equipment_name || row.harvester_name || row.equipment?.name || '—',
    },
    {
      key: 'purchase_amount',
      label: 'Purchase Amount',
      render: (row) => money(row.purchase_amount),
    },
    {
      key: 'subsidy_percentage',
      label: 'Subsidy %',
      render: (row) =>
        row.subsidy_percentage !== undefined ? `${row.subsidy_percentage}%` : '—',
    },
    {
      key: 'claimed_amount',
      label: 'Claimed Amount',
      render: (row) => money(row.claimed_amount),
    },
    {
      key: 'claim_date',
      label: 'Claim Date',
      render: (row) =>
        row.claim_date ? String(row.claim_date).slice(0, 10) : '—',
    },
    {
      key: 'claim_status',
      label: 'Claim Status',
      render: (row) => <StatusBadge status={row.claim_status || row.status || 'submitted'} />,
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) => (
        <Button
          variant="outline"
          size="sm"
          icon={Pencil}
          onClick={() => {
            setEditingClaim(row);
            setForm({
              equipment_id: String(row.equipment_id ?? ''),
              purchase_amount: String(row.purchase_amount ?? ''),
              subsidy_percentage: String(row.subsidy_percentage ?? 40),
              claimed_amount: String(row.claimed_amount ?? ''),
              application_reference: String(row.application_reference ?? ''),
              approved_amount: String(row.approved_amount ?? ''),
              amount_received: String(row.amount_received ?? ''),
              claim_status: String(row.status || row.claim_status || 'submitted').toLowerCase(),
              claim_date: row.claim_date ? String(row.claim_date).slice(0, 10) : '',
              notes: '',
            });
            setFieldErrors({});
            setFormError('');
            setFormOpen(true);
          }}
        >
          Update
        </Button>
      ),
    },
  ];

  const equipmentOptions = equipmentList.map((eq) => ({
    value: String(getId(eq)),
    label: eq.type ? `${eq.name} (${eq.type})` : eq.name,
  }));

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">Subsidy Tracking</h3>
          <p className="card-subtitle">
            Track harvester subsidy claims using configurable subsidy percentages (e.g. 40%).
          </p>
        </div>
        <div className="filter-bar">
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadData} disabled={loading}>
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => {
              setEditingClaim(null);
              setForm({
                ...EMPTY_FORM,
                claim_date: getTodayIST(),
              });
              setFieldErrors({});
              setFormError('');
              setFormOpen(true);
            }}
          >
            Add Claim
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
          <ErrorBanner message={error} onRetry={loadData} />
        </div>
      )}

      <DataTable
        columns={columns}
        rows={subsidies}
        loading={loading}
        emptyIcon={Landmark}
        emptyTitle="No subsidy claims"
        emptyDescription="Record harvester subsidy claims to monitor approval status and payouts."
      />

      <Modal
        isOpen={formOpen}
        title={editingClaim ? 'Update Subsidy Claim' : 'Add Subsidy Claim'}
        subtitle="Subsidy percentage is configurable per claim (for example, 40%)."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="subsidy-form" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingClaim ? 'Update Claim' : 'Save Claim'}
            </Button>
          </>
        }
      >
        <form id="subsidy-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Harvester / Equipment"
              name="equipment_id"
              as="select"
              placeholder="Select equipment"
              options={equipmentOptions}
              value={form.equipment_id}
              onChange={(e) => setForm((p) => ({ ...p, equipment_id: e.target.value }))}
              error={fieldErrors.equipment_id}
              required
              disabled={submitting}
            />
            <InputField
              label="Purchase Amount (₹)"
              name="purchase_amount"
              type="number"
              min="1"
              step="0.01"
              value={form.purchase_amount}
              onChange={(e) => {
                const purchase = e.target.value;
                setForm((p) => ({
                  ...p,
                  purchase_amount: purchase,
                  claimed_amount:
                    calcClaimPreview(purchase, p.subsidy_percentage) || p.claimed_amount,
                }));
              }}
              error={fieldErrors.purchase_amount}
              required
              disabled={submitting}
            />
            <InputField
              label="Subsidy Percentage (%)"
              name="subsidy_percentage"
              type="number"
              min="0"
              max="100"
              step="0.1"
              placeholder="e.g. 40"
              value={form.subsidy_percentage}
              onChange={(e) => {
                const pct = e.target.value;
                setForm((p) => ({
                  ...p,
                  subsidy_percentage: pct,
                  claimed_amount:
                    calcClaimPreview(p.purchase_amount, pct) || p.claimed_amount,
                }));
              }}
              error={fieldErrors.subsidy_percentage}
              required
              disabled={submitting}
            />
            <InputField
              label="Claimed Amount (₹)"
              name="claimed_amount"
              type="number"
              min="0"
              step="0.01"
              value={form.claimed_amount}
              onChange={(e) => setForm((p) => ({ ...p, claimed_amount: e.target.value }))}
              helperText="Editable; previewed from purchase amount × subsidy %."
              disabled={submitting}
            />
            <InputField
              label="Application Reference"
              name="application_reference"
              value={form.application_reference}
              onChange={(e) => setForm((p) => ({ ...p, application_reference: e.target.value }))}
              placeholder="e.g. SUB-2026-001"
              disabled={submitting}
            />
            <InputField
              label="Approved Amount (₹)"
              name="approved_amount"
              type="number"
              min="0"
              step="0.01"
              value={form.approved_amount}
              onChange={(e) => setForm((p) => ({ ...p, approved_amount: e.target.value }))}
              disabled={submitting}
            />
            <InputField
              label="Amount Received (₹)"
              name="amount_received"
              type="number"
              min="0"
              step="0.01"
              value={form.amount_received}
              onChange={(e) => setForm((p) => ({ ...p, amount_received: e.target.value }))}
              disabled={submitting}
            />
            <InputField
              label="Claim Status"
              name="claim_status"
              as="select"
              options={SUBSIDY_STATUS_OPTIONS}
              value={form.claim_status}
              onChange={(e) => setForm((p) => ({ ...p, claim_status: e.target.value }))}
              disabled={submitting}
            />
            <InputField
              label="Claim Date"
              name="claim_date"
              type="date"
              value={form.claim_date}
              onChange={(e) => setForm((p) => ({ ...p, claim_date: e.target.value }))}
              error={fieldErrors.claim_date}
              required
              disabled={submitting}
            />
            <InputField
              label="Notes (Optional)"
              name="notes"
              as="textarea"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              fullWidth
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>
    </section>
  );
}
