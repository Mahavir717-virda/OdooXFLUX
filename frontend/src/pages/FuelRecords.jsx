import { useCallback, useEffect, useMemo, useState } from 'react';
import { Fuel, Plus, RefreshCw } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import DashboardCard from '../components/DashboardCard';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { EQUIPMENT_TYPES, formatLabel } from '../config/bookingOptions';
import { bookingsApi, equipmentApi, fuelRecordsApi } from '../services/api';
import { getTodayIST } from '../utils/date';

function getId(item) {
  return item?.id ?? item?._id;
}

const EMPTY_FORM = {
  equipment_id: '',
  booking_id: '',
  liters: '',
  price_per_liter: '',
  total_cost: '',
  date: '',
  notes: '',
};

export default function FuelRecords() {
  const [records, setRecords] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);
  const [equipmentList, setEquipmentList] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [equipmentFilter, setEquipmentFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recList, eqList, bkList, sumList] = await Promise.all([
        fuelRecordsApi.list(),
        equipmentApi.list().catch(() => []),
        bookingsApi.list().catch(() => []),
        fuelRecordsApi.getSummary().catch(() => []),
      ]);
      setRecords(recList);
      setEquipmentList(eqList);
      setBookings(bkList);
      setSummaryRows(sumList);
    } catch (err) {
      setError(err?.message || 'Failed to load fuel records.');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fuelRecordsApi.list(),
      equipmentApi.list().catch(() => []),
      bookingsApi.list().catch(() => []),
      fuelRecordsApi.getSummary().catch(() => []),
    ])
      .then(([recList, eqList, bkList, sumList]) => {
        if (!active) return;
        setRecords(recList);
        setEquipmentList(eqList);
        setBookings(bkList);
        setSummaryRows(sumList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load fuel records.');
        setRecords([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (
        typeFilter &&
        String(r.equipment_type || '').toLowerCase() !== typeFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        equipmentFilter &&
        String(r.equipment_id ?? r.equipment?.id ?? '') !== equipmentFilter
      ) {
        return false;
      }
      return true;
    });
  }, [records, typeFilter, equipmentFilter]);

  const machineExpenses = useMemo(() => {
    if (!typeFilter && !equipmentFilter && summaryRows.length > 0) return summaryRows;
    const map = new Map();
    filteredRecords.forEach((r) => {
      const key = String(r.equipment_id ?? r.equipment_name ?? 'unknown');
      const existing = map.get(key) || {
        id: key,
        equipment_name: r.equipment_name || r.equipment?.name || 'Unknown Machine',
        equipment_type: r.equipment_type || '',
        total_liters: 0,
        total_cost: 0,
        entries: 0,
      };
      existing.total_liters += Number(r.liters ?? r.fuel_liters ?? 0);
      existing.total_cost += Number(r.total_cost ?? r.total_amount ?? 0);
      existing.entries += 1;
      map.set(key, existing);
    });
    return Array.from(map.values());
  }, [summaryRows, filteredRecords, typeFilter, equipmentFilter]);

  const totals = useMemo(() => {
    const totalLiters = filteredRecords.reduce(
      (sum, r) => sum + Number(r.liters ?? r.fuel_liters ?? 0),
      0
    );
    const totalCost = filteredRecords.reduce(
      (sum, r) => sum + Number(r.total_cost ?? r.total_amount ?? 0),
      0
    );
    return { totalLiters, totalCost };
  }, [filteredRecords]);

  const updateCostField = (nextLiters, nextPrice) => {
    const l = Number(nextLiters);
    const p = Number(nextPrice);
    if (nextLiters !== '' && nextPrice !== '' && !Number.isNaN(l) && !Number.isNaN(p)) {
      return (l * p).toFixed(2);
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.equipment_id) errors.equipment_id = 'Select equipment.';
    if (form.liters === '' || Number(form.liters) <= 0) {
      errors.liters = 'Enter fuel litres (> 0).';
    }
    if (form.price_per_liter === '' || Number(form.price_per_liter) <= 0) {
      errors.price_per_liter = 'Enter price per litre (> 0).';
    }
    if (form.total_cost === '' || Number(form.total_cost) <= 0) {
      errors.total_cost = 'Enter total cost (> 0).';
    }
    if (!form.date) errors.date = 'Select date.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');
    try {
      await fuelRecordsApi.create({
        equipment_id: form.equipment_id,
        booking_id: form.booking_id || undefined,
        liters: Number(form.liters),
        price_per_liter: Number(form.price_per_liter),
        total_cost: Number(form.total_cost),
        date: form.date,
        notes: form.notes.trim() || undefined,
      });
      setSuccess('Fuel record saved successfully.');
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to save fuel record.');
    } finally {
      setSubmitting(false);
    }
  };

  const historyColumns = [
    {
      key: 'date',
      label: 'Date',
      render: (row) => (row.date ? String(row.date).slice(0, 10) : '—'),
    },
    {
      key: 'equipment',
      label: 'Equipment',
      render: (row) => row.equipment_name || row.equipment?.name || '—',
    },
    {
      key: 'equipment_type',
      label: 'Vehicle Type',
      render: (row) => (row.equipment_type ? formatLabel(row.equipment_type) : '—'),
    },
    {
      key: 'booking',
      label: 'Related Booking',
      render: (row) => row.booking_code || (row.booking_id ? `#${row.booking_id}` : '—'),
    },
    {
      key: 'liters',
      label: 'Litres',
      render: (row) => `${row.liters ?? row.fuel_liters ?? 0} L`,
    },
    {
      key: 'price_per_liter',
      label: 'Price / L',
      render: (row) =>
        row.price_per_liter !== undefined ? `₹${row.price_per_liter}` : '—',
    },
    {
      key: 'total_cost',
      label: 'Total Cost',
      render: (row) =>
        `₹${Number(row.total_cost ?? row.total_amount ?? 0).toFixed(2)}`,
    },
  ];

  const expenseColumns = [
    {
      key: 'equipment_name',
      label: 'Equipment',
      render: (row) => row.equipment_name || row.name || '—',
    },
    {
      key: 'entries',
      label: 'Entries',
      render: (row) => row.entries ?? row.record_count ?? '—',
    },
    {
      key: 'total_liters',
      label: 'Total Litres',
      render: (row) => `${Number(row.total_liters ?? 0).toFixed(2)} L`,
    },
    {
      key: 'total_cost',
      label: 'Total Fuel Expense',
      render: (row) => `₹${Number(row.total_cost ?? 0).toFixed(2)}`,
    },
  ];

  const equipmentOptions = equipmentList.map((eq) => ({
    value: String(getId(eq)),
    label: eq.code ? `${eq.name} (${eq.code})` : eq.name,
  }));

  const filteredEquipmentOptions = (typeFilter
    ? equipmentList.filter(
        (eq) => String(eq.equipment_type || eq.type || '').toLowerCase() === typeFilter.toLowerCase()
      )
    : equipmentList
  ).map((eq) => ({
    value: String(getId(eq)),
    label: eq.code ? `${eq.name} (${eq.code})` : eq.name,
  }));

  const bookingOptions = bookings.map((b) => ({
    value: String(getId(b)),
    label: `${b.booking_code || `#${getId(b)}`} — ${b.farmer_name || 'Farmer'}`,
  }));

  return (
    <div className="page">
      <PageHeader
        title="Fuel Records"
        description="Log diesel refills, link bookings, and track machine-wise fuel expenses."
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
                  date: getTodayIST(),
                });
                setFieldErrors({});
                setFormError('');
                setFormOpen(true);
              }}
            >
              Add Fuel Record
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      <div className="grid-3">
        <DashboardCard
          title="Total Fuel Logged"
          value={`${totals.totalLiters.toFixed(1)} L`}
          helper={`${filteredRecords.length} record(s)`}
          icon={Fuel}
        />
        <DashboardCard
          title="Total Fuel Cost"
          value={`₹${totals.totalCost.toFixed(2)}`}
          helper="Across all machines"
          icon={Fuel}
        />
        <DashboardCard
          title="Machines Tracked"
          value={machineExpenses.length}
          helper="With logged fuel entries"
          icon={Fuel}
        />
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Fuel History</h3>
            <p className="card-subtitle">All recorded refills and linked bookings</p>
          </div>
          <div className="filter-bar">
            <InputField
              name="fuelTypeFilter"
              as="select"
              placeholder="All Vehicle Types"
              options={EQUIPMENT_TYPES}
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setEquipmentFilter('');
              }}
            />
            <InputField
              name="fuelEquipmentFilter"
              as="select"
              placeholder="All Equipment"
              options={filteredEquipmentOptions}
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value)}
            />
          </div>
        </div>
        <DataTable
          columns={historyColumns}
          rows={filteredRecords}
          loading={loading}
          emptyIcon={Fuel}
          emptyTitle="No fuel records found"
          emptyDescription="Click 'Add Fuel Record' to log equipment diesel usage."
        />
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Machine-wise Fuel Expenses</h3>
            <p className="card-subtitle">Total litres and fuel cost per machine</p>
          </div>
        </div>
        <DataTable
          columns={expenseColumns}
          rows={machineExpenses}
          loading={loading}
          emptyIcon={Fuel}
          emptyTitle="No machine expenses yet"
          emptyDescription="Machine-wise totals appear once fuel records are loaded."
        />
      </section>

      <Modal
        isOpen={formOpen}
        title="Add Fuel Record"
        subtitle="Total cost calculates automatically from litres × price per litre."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="fuel-form" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Fuel Record'}
            </Button>
          </>
        }
      >
        <form id="fuel-form" onSubmit={handleSubmit} noValidate>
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
              placeholder="Select equipment"
              options={equipmentOptions}
              value={form.equipment_id}
              onChange={(e) => setForm((p) => ({ ...p, equipment_id: e.target.value }))}
              error={fieldErrors.equipment_id}
              required
              disabled={submitting}
            />
            <InputField
              label="Related Booking (Optional)"
              name="booking_id"
              as="select"
              placeholder="None"
              options={bookingOptions}
              value={form.booking_id}
              onChange={(e) => setForm((p) => ({ ...p, booking_id: e.target.value }))}
              disabled={submitting}
            />
            <InputField
              label="Fuel Litres"
              name="liters"
              type="number"
              min="0.1"
              step="0.1"
              value={form.liters}
              onChange={(e) => {
                const liters = e.target.value;
                setForm((p) => ({
                  ...p,
                  liters,
                  total_cost: updateCostField(liters, p.price_per_liter) || p.total_cost,
                }));
              }}
              error={fieldErrors.liters}
              required
              disabled={submitting}
            />
            <InputField
              label="Price per Litre (₹)"
              name="price_per_liter"
              type="number"
              min="0.1"
              step="0.1"
              value={form.price_per_liter}
              onChange={(e) => {
                const price = e.target.value;
                setForm((p) => ({
                  ...p,
                  price_per_liter: price,
                  total_cost: updateCostField(p.liters, price) || p.total_cost,
                }));
              }}
              error={fieldErrors.price_per_liter}
              required
              disabled={submitting}
            />
            <InputField
              label="Total Cost (₹)"
              name="total_cost"
              type="number"
              min="0.1"
              step="0.01"
              value={form.total_cost}
              onChange={(e) => setForm((p) => ({ ...p, total_cost: e.target.value }))}
              error={fieldErrors.total_cost}
              required
              disabled={submitting}
            />
            <InputField
              label="Date"
              name="date"
              type="date"
              value={form.date}
              onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
              error={fieldErrors.date}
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
    </div>
  );
}
