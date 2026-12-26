import { useCallback, useEffect, useMemo, useState } from 'react';
import { Hammer, RefreshCw, RotateCcw, ArrowRightLeft } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import DashboardCard from '../components/DashboardCard';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { farmersApi, toolRentalsApi } from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
}

const EMPTY_CHECKOUT = {
  tool_id: '',
  farmer_id: '',
  checkout_date: '',
  expected_return_date: '',
  deposit_amount: '',
  condition_before: 'Good',
};

const EMPTY_RETURN = {
  return_date: '',
  condition_after: 'Good',
  late_fee: '',
  damage_deduction: '0',
  notes: '',
};

export default function ToolRentals() {
  const { role } = useAuth();
  const canManage = role === ROLES.ADMIN || role === ROLES.MANAGER;
  const [tools, setTools] = useState([]);
  const [rentals, setRentals] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeTab, setActiveTab] = useState('available');

  // Checkout modal
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState(EMPTY_CHECKOUT);
  const [checkoutErrors, setCheckoutErrors] = useState({});
  const [checkoutError, setCheckoutError] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  // Return modal
  const [returningRental, setReturningRental] = useState(null);
  const [returnForm, setReturnForm] = useState(EMPTY_RETURN);
  const [returnErrors, setReturnErrors] = useState({});
  const [returnError, setReturnError] = useState('');
  const [returning, setReturning] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [toolList, rentalList, farmerList] = await Promise.all([
        toolRentalsApi.listTools(),
        toolRentalsApi.listRentals(),
        canManage ? farmersApi.list().catch(() => []) : Promise.resolve([]),
      ]);
      setTools(toolList);
      setRentals(rentalList);
      setFarmers(farmerList);
    } catch (err) {
      setError(err?.message || 'Failed to load tool rental data.');
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    let active = true;
    Promise.all([
      toolRentalsApi.listTools(),
      toolRentalsApi.listRentals(),
      canManage ? farmersApi.list().catch(() => []) : Promise.resolve([]),
    ])
      .then(([toolList, rentalList, farmerList]) => {
        if (!active) return;
        setTools(toolList);
        setRentals(rentalList);
        setFarmers(farmerList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load tool rental data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canManage]);

  const availableTools = useMemo(
    () =>
      tools.filter(
        (t) => String(t.status || 'available').toLowerCase() === 'available'
      ),
    [tools]
  );

  const activeRentals = useMemo(
    () =>
      rentals.filter((r) => {
        const s = String(r.status || '').toLowerCase();
        return (
          s === 'rented' ||
          s === 'active' ||
          s === 'checked out' ||
          s === 'checked_out' ||
          s === 'overdue'
        );
      }),
    [rentals]
  );

  const returnedRentals = useMemo(
    () =>
      rentals.filter((r) => String(r.status || '').toLowerCase() === 'returned'),
    [rentals]
  );

  const overdueRentals = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return activeRentals.filter((r) => {
      const s = String(r.status || '').toLowerCase();
      if (s === 'overdue') return true;
      const expected = r.expected_return_date
        ? String(r.expected_return_date).slice(0, 10)
        : '';
      return expected && expected < today;
    });
  }, [activeRentals]);

  const openCheckout = (tool) => {
    setCheckoutForm({
      ...EMPTY_CHECKOUT,
      tool_id: tool ? String(getId(tool)) : '',
      checkout_date: new Date().toISOString().slice(0, 10),
    });
    setCheckoutErrors({});
    setCheckoutError('');
    setCheckoutOpen(true);
  };

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!checkoutForm.tool_id) errors.tool_id = 'Select a tool.';
    if (!checkoutForm.farmer_id) errors.farmer_id = 'Select a farmer.';
    if (!checkoutForm.checkout_date) errors.checkout_date = 'Select checkout date.';
    if (!checkoutForm.expected_return_date) {
      errors.expected_return_date = 'Select expected return date.';
    } else if (checkoutForm.expected_return_date < checkoutForm.checkout_date) {
      errors.expected_return_date = 'Expected return must be on or after checkout date.';
    }
    if (checkoutForm.deposit_amount === '' || Number(checkoutForm.deposit_amount) < 0) {
      errors.deposit_amount = 'Enter a valid deposit amount.';
    }
    setCheckoutErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setCheckingOut(true);
    setCheckoutError('');
    setSuccess('');
    try {
      await toolRentalsApi.checkout({
        tool_id: checkoutForm.tool_id,
        farmer_id: checkoutForm.farmer_id,
        checkout_date: checkoutForm.checkout_date,
        expected_return_date: checkoutForm.expected_return_date,
        deposit_amount: Number(checkoutForm.deposit_amount),
        condition_before: checkoutForm.condition_before.trim() || 'Good',
      });
      setSuccess('Tool checked out successfully.');
      setCheckoutOpen(false);
      await loadData();
    } catch (err) {
      setCheckoutError(err?.message || 'Failed to checkout tool.');
    } finally {
      setCheckingOut(false);
    }
  };

  const openReturn = (rental) => {
    setReturningRental(rental);
    setReturnForm({
      ...EMPTY_RETURN,
      return_date: new Date().toISOString().slice(0, 10),
    });
    setReturnErrors({});
    setReturnError('');
  };

  const estimatedLateFee = useMemo(() => {
    if (!returningRental) return 0;
    if (returnForm.late_fee !== '') return Math.max(0, Number(returnForm.late_fee || 0));
    const expected = returningRental.expected_return_date
      ? String(returningRental.expected_return_date).slice(0, 10)
      : '';
    const actual = returnForm.return_date;
    if (!expected || !actual || actual <= expected) return 0;
    const diffDays = Math.round(
      (new Date(actual) - new Date(expected)) / (1000 * 60 * 60 * 24)
    );
    const dailyRate = Number(returningRental.daily_rate ?? 300);
    return Math.max(0, diffDays * dailyRate);
  }, [returningRental, returnForm.late_fee, returnForm.return_date]);

  const computedRefund = useMemo(() => {
    if (!returningRental) return 0;
    const deposit = Number(returningRental.deposit_amount ?? 0);
    const damage = Number(returnForm.damage_deduction || 0);
    return Math.max(0, deposit - estimatedLateFee - damage);
  }, [returningRental, estimatedLateFee, returnForm.damage_deduction]);

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!returnForm.return_date) errors.return_date = 'Select return date.';
    if (!returnForm.condition_after.trim()) {
      errors.condition_after = 'Record tool condition after return.';
    }
    if (returnForm.late_fee !== '' && Number(returnForm.late_fee) < 0) {
      errors.late_fee = 'Cannot be negative.';
    }
    if (Number(returnForm.damage_deduction) < 0) {
      errors.damage_deduction = 'Cannot be negative.';
    }
    setReturnErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setReturning(true);
    setReturnError('');
    setSuccess('');
    try {
      await toolRentalsApi.returnTool(getId(returningRental), {
        actual_return_date: returnForm.return_date,
        return_date: returnForm.return_date,
        condition_after: returnForm.condition_after.trim(),
        late_fee: returnForm.late_fee === '' ? undefined : Number(returnForm.late_fee),
        damage_deduction: Number(returnForm.damage_deduction || 0),
        notes: returnForm.notes.trim() || undefined,
      });
      setSuccess('Tool return recorded successfully.');
      setReturningRental(null);
      await loadData();
    } catch (err) {
      setReturnError(err?.message || 'Failed to record tool return.');
    } finally {
      setReturning(false);
    }
  };

  const toolColumns = [
    { key: 'name', label: 'Tool Name' },
    { key: 'category', label: 'Category', render: (row) => row.category || '—' },
    {
      key: 'daily_rate',
      label: 'Rate / Day',
      render: (row) =>
        row.daily_rate !== undefined ? `₹${row.daily_rate}` : '—',
    },
    {
      key: 'condition',
      label: 'Condition',
      render: (row) => row.condition || 'Good',
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Available'} />,
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            label: 'Action',
            render: (row) => (
              <Button
                variant="secondary"
                size="sm"
                icon={ArrowRightLeft}
                onClick={() => openCheckout(row)}
              >
                Checkout
              </Button>
            ),
          },
        ]
      : []),
  ];

  const rentalColumns = [
    {
      key: 'tool',
      label: 'Tool',
      render: (row) => row.tool_name || row.tool?.name || '—',
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'checkout_date',
      label: 'Checkout Date',
      render: (row) =>
        row.checkout_date ? String(row.checkout_date).slice(0, 10) : '—',
    },
    {
      key: 'expected_return_date',
      label: 'Expected Return',
      render: (row) =>
        row.expected_return_date
          ? String(row.expected_return_date).slice(0, 10)
          : '—',
    },
    {
      key: 'deposit_amount',
      label: 'Deposit',
      render: (row) =>
        row.deposit_amount !== undefined ? `₹${row.deposit_amount}` : '—',
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Rented'} />,
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            label: 'Action',
            render: (row) => (
              <Button
                variant="primary"
                size="sm"
                icon={RotateCcw}
                onClick={() => openReturn(row)}
              >
                Record Return
              </Button>
            ),
          },
        ]
      : []),
  ];

  const returnedColumns = rentalColumns.filter((c) => c.key !== 'actions');

  const toolOptions = availableTools.map((t) => ({
    value: String(getId(t)),
    label: t.name,
  }));

  const farmerOptions = farmers.map((f) => ({
    value: String(getId(f)),
    label: f.phone ? `${f.name} (${f.phone})` : f.name,
  }));

  return (
    <div className="page">
      <PageHeader
        title="Small Tool Rentals"
        description="Checkout and return smaller implements with deposit, condition, late fee, and refund tracking."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadData} disabled={loading}>
              Refresh
            </Button>
            {canManage && (
              <Button variant="primary" icon={ArrowRightLeft} onClick={() => openCheckout(null)}>
                Checkout Tool
              </Button>
            )}
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      <div className="grid-3">
        <DashboardCard
          title="Available Tools"
          value={availableTools.length}
          helper="Ready for checkout"
          icon={Hammer}
        />
        <DashboardCard
          title="With Farmers"
          value={activeRentals.length}
          helper="Active tool rentals"
          icon={ArrowRightLeft}
        />
        <DashboardCard
          title="Overdue Tools"
          value={overdueRentals.length}
          helper="Past expected return date"
          icon={RotateCcw}
        />
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'available' ? 'active' : ''}`}
          onClick={() => setActiveTab('available')}
        >
          Available Tools ({availableTools.length})
        </button>
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'active' ? 'active' : ''}`}
          onClick={() => setActiveTab('active')}
        >
          With Farmers ({activeRentals.length})
        </button>
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'overdue' ? 'active' : ''}`}
          onClick={() => setActiveTab('overdue')}
        >
          Overdue ({overdueRentals.length})
        </button>
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'returned' ? 'active' : ''}`}
          onClick={() => setActiveTab('returned')}
        >
          Returned ({returnedRentals.length})
        </button>
      </div>

      <section className="card">
        {activeTab === 'available' && (
          <DataTable
            columns={toolColumns}
            rows={availableTools}
            loading={loading}
            emptyIcon={Hammer}
            emptyTitle="No available tools"
            emptyDescription="Tools reported as available by the backend API will appear here."
          />
        )}
        {activeTab === 'active' && (
          <DataTable
            columns={rentalColumns}
            rows={activeRentals}
            loading={loading}
            emptyIcon={ArrowRightLeft}
            emptyTitle="No tools currently checked out"
            emptyDescription="Tools currently rented out to farmers will appear here."
          />
        )}
        {activeTab === 'overdue' && (
          <DataTable
            columns={rentalColumns}
            rows={overdueRentals}
            loading={loading}
            emptyIcon={RotateCcw}
            emptyTitle="No overdue tools"
            emptyDescription="Tools past their expected return date will be flagged here."
          />
        )}
        {activeTab === 'returned' && (
          <DataTable
            columns={returnedColumns}
            rows={returnedRentals}
            loading={loading}
            emptyIcon={RotateCcw}
            emptyTitle="No returned tools"
            emptyDescription="Completed tool rentals will appear here."
          />
        )}
      </section>

      {/* Checkout Modal */}
      <Modal
        isOpen={checkoutOpen}
        title="Checkout Tool"
        subtitle="Record deposit and tool condition before handing over."
        onClose={() => !checkingOut && setCheckoutOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setCheckoutOpen(false)} disabled={checkingOut}>
              Cancel
            </Button>
            <Button type="submit" form="checkout-form" variant="primary" disabled={checkingOut}>
              {checkingOut ? 'Checking out...' : 'Confirm Checkout'}
            </Button>
          </>
        }
      >
        <form id="checkout-form" onSubmit={handleCheckoutSubmit} noValidate>
          {checkoutError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={checkoutError} onClose={() => setCheckoutError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Tool"
              name="tool_id"
              as="select"
              placeholder="Select tool"
              options={toolOptions}
              value={checkoutForm.tool_id}
              onChange={(e) => setCheckoutForm((p) => ({ ...p, tool_id: e.target.value }))}
              error={checkoutErrors.tool_id}
              required
              disabled={checkingOut}
            />
            <InputField
              label="Farmer"
              name="farmer_id"
              as="select"
              placeholder="Select farmer"
              options={farmerOptions}
              value={checkoutForm.farmer_id}
              onChange={(e) => setCheckoutForm((p) => ({ ...p, farmer_id: e.target.value }))}
              error={checkoutErrors.farmer_id}
              required
              disabled={checkingOut}
            />
            <InputField
              label="Checkout Date"
              name="checkout_date"
              type="date"
              value={checkoutForm.checkout_date}
              onChange={(e) => setCheckoutForm((p) => ({ ...p, checkout_date: e.target.value }))}
              error={checkoutErrors.checkout_date}
              required
              disabled={checkingOut}
            />
            <InputField
              label="Expected Return Date"
              name="expected_return_date"
              type="date"
              value={checkoutForm.expected_return_date}
              onChange={(e) =>
                setCheckoutForm((p) => ({ ...p, expected_return_date: e.target.value }))
              }
              error={checkoutErrors.expected_return_date}
              required
              disabled={checkingOut}
            />
            <InputField
              label="Deposit Amount (₹)"
              name="deposit_amount"
              type="number"
              min="0"
              value={checkoutForm.deposit_amount}
              onChange={(e) =>
                setCheckoutForm((p) => ({ ...p, deposit_amount: e.target.value }))
              }
              error={checkoutErrors.deposit_amount}
              required
              disabled={checkingOut}
            />
            <InputField
              label="Condition Before Checkout"
              name="condition_before"
              value={checkoutForm.condition_before}
              onChange={(e) =>
                setCheckoutForm((p) => ({ ...p, condition_before: e.target.value }))
              }
              placeholder="e.g. Good, minor wear"
              disabled={checkingOut}
            />
          </div>
        </form>
      </Modal>

      {/* Return Modal */}
      <Modal
        isOpen={Boolean(returningRental)}
        title="Record Tool Return"
        subtitle={
          returningRental
            ? `Deposit collected: ₹${returningRental.deposit_amount ?? 0}`
            : undefined
        }
        onClose={() => !returning && setReturningRental(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setReturningRental(null)} disabled={returning}>
              Cancel
            </Button>
            <Button type="submit" form="return-form" variant="primary" disabled={returning}>
              {returning ? 'Saving...' : 'Complete Return'}
            </Button>
          </>
        }
      >
        <form id="return-form" onSubmit={handleReturnSubmit} noValidate>
          {returnError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={returnError} onClose={() => setReturnError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Return Date"
              name="return_date"
              type="date"
              value={returnForm.return_date}
              onChange={(e) => setReturnForm((p) => ({ ...p, return_date: e.target.value }))}
              error={returnErrors.return_date}
              required
              disabled={returning}
            />
            <InputField
              label="Condition After Return"
              name="condition_after"
              value={returnForm.condition_after}
              onChange={(e) =>
                setReturnForm((p) => ({ ...p, condition_after: e.target.value }))
              }
              error={returnErrors.condition_after}
              placeholder="e.g. Good, damaged blade"
              required
              disabled={returning}
            />
            <InputField
              label="Late Fee (₹) — optional override"
              name="late_fee"
              type="number"
              min="0"
              placeholder={`Auto: ₹${estimatedLateFee.toFixed(2)}`}
              value={returnForm.late_fee}
              onChange={(e) => setReturnForm((p) => ({ ...p, late_fee: e.target.value }))}
              error={returnErrors.late_fee}
              helperText="Leave blank to let the backend calculate late fee automatically."
              disabled={returning}
            />
            <InputField
              label="Damage Deduction (₹)"
              name="damage_deduction"
              type="number"
              min="0"
              value={returnForm.damage_deduction}
              onChange={(e) =>
                setReturnForm((p) => ({ ...p, damage_deduction: e.target.value }))
              }
              error={returnErrors.damage_deduction}
              disabled={returning}
            />
            <InputField
              label="Estimated Refund Amount (₹)"
              name="refund_preview"
              value={`₹${computedRefund.toFixed(2)}`}
              readOnly
              helperText="Deposit minus late fee and damage deduction (verified by backend)."
              fullWidth
            />
            <InputField
              label="Notes (Optional)"
              name="notes"
              as="textarea"
              value={returnForm.notes}
              onChange={(e) => setReturnForm((p) => ({ ...p, notes: e.target.value }))}
              fullWidth
              disabled={returning}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
