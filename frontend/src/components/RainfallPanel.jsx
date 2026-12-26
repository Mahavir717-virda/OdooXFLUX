import { useCallback, useEffect, useState } from 'react';
import { CloudRain, Plus, RefreshCw } from 'lucide-react';
import DataTable from './DataTable';
import Button from './Button';
import InputField from './InputField';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { ErrorBanner, SuccessBanner } from './StateMessage';
import { rainfallApi } from '../services/api';

const EMPTY_FORM = {
  village_id: '',
  recorded_date: '',
  rainfall_mm: '',
  notes: '',
};

const SOYBEAN_THRESHOLD_MM = 100;

function getId(item) {
  return item?.id ?? item?._id ?? '';
}

function getAccumulated(row) {
  const value =
    row.accumulated_rainfall_mm ??
    row.accumulated_mm ??
    row.accumulatedRainfall;
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
}

export default function RainfallPanel({ villages = [] }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [villageFilter, setVillageFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadRainfall = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = villageFilter ? { village_id: villageFilter } : undefined;
      const list = await rainfallApi.list(params);
      setRecords(list);
    } catch (err) {
      setError(err?.message || 'Failed to load rainfall records.');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [villageFilter]);

  useEffect(() => {
    let active = true;
    const params = villageFilter ? { village_id: villageFilter } : undefined;
    rainfallApi
      .list(params)
      .then((list) => {
        if (active) setRecords(list);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load rainfall records.');
        setRecords([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [villageFilter]);

  const validate = () => {
    const errors = {};
    if (!form.village_id) errors.village_id = 'Select a village.';
    if (!form.recorded_date) errors.recorded_date = 'Select recorded date.';
    if (form.rainfall_mm === '' || Number(form.rainfall_mm) < 0) {
      errors.rainfall_mm = 'Enter a valid rainfall value (0 or greater).';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setFormError('');
    setSuccess('');

    try {
      await rainfallApi.create({
        village_id: form.village_id,
        recorded_date: form.recorded_date,
        rainfall_mm: Number(form.rainfall_mm),
        notes: form.notes.trim() || undefined,
      });
      setSuccess('Rainfall record saved.');
      setFormOpen(false);
      setForm(EMPTY_FORM);
      await loadRainfall();
    } catch (err) {
      setFormError(err?.message || 'Failed to save rainfall record.');
    } finally {
      setSubmitting(false);
    }
  };

  const villageOptions = villages.map((v) => ({
    value: String(getId(v)),
    label: v.district ? `${v.name} (${v.district})` : v.name,
  }));

  const columns = [
    {
      key: 'village',
      label: 'Village',
      render: (row) => row.village_name || row.village?.name || '—',
    },
    {
      key: 'recorded_date',
      label: 'Recorded Date',
      render: (row) =>
        row.recorded_date ? String(row.recorded_date).slice(0, 10) : '—',
    },
    {
      key: 'rainfall_mm',
      label: 'Rainfall (mm)',
      render: (row) => {
        const val = row.rainfall_mm ?? row.rainfallMm;
        return val !== undefined && val !== null ? `${val} mm` : '—';
      },
    },
    {
      key: 'accumulated_rainfall',
      label: 'Accumulated Rainfall',
      render: (row) => {
        const acc = getAccumulated(row);
        if (acc === null) return 'Not provided by API';
        const periodLabel = row.accumulation_period || row.period_label;
        return periodLabel ? `${acc} mm (${periodLabel})` : `${acc} mm`;
      },
    },
    {
      key: 'threshold',
      label: 'Soybean 100 mm Threshold',
      render: (row) => {
        const acc = getAccumulated(row);
        if (acc === null) {
          return <StatusBadge status="Pending Data" variant="neutral" />;
        }
        return acc >= SOYBEAN_THRESHOLD_MM ? (
          <StatusBadge status={`Reached (≥ ${SOYBEAN_THRESHOLD_MM} mm)`} variant="warning" />
        ) : (
          <StatusBadge status={`Below ${SOYBEAN_THRESHOLD_MM} mm`} variant="info" />
        );
      },
    },
  ];

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">Rainfall & Soybean 100 mm Threshold</h3>
          <p className="card-subtitle">
            Displays accumulated rainfall exactly as reported by the backend API.
          </p>
        </div>
        <div className="filter-bar">
          <InputField
            name="rainfallVillageFilter"
            as="select"
            placeholder="All Villages"
            options={villageOptions}
            value={villageFilter}
            onChange={(e) => setVillageFilter(e.target.value)}
          />
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadRainfall} disabled={loading}>
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => {
              setForm(EMPTY_FORM);
              setFieldErrors({});
              setFormError('');
              setFormOpen(true);
            }}
          >
            Add Rainfall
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
          <ErrorBanner message={error} onRetry={loadRainfall} />
        </div>
      )}

      <DataTable
        columns={columns}
        rows={records}
        loading={loading}
        emptyIcon={CloudRain}
        emptyTitle="No rainfall records"
        emptyDescription="Rainfall readings and accumulated totals will appear here from the backend API."
      />

      <Modal
        isOpen={formOpen}
        title="Add Rainfall Record"
        subtitle="Record village rainfall in millimeters."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="rainfall-form" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Record'}
            </Button>
          </>
        }
      >
        <form id="rainfall-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Village"
              name="village_id"
              as="select"
              placeholder="Select village"
              options={villageOptions}
              value={form.village_id}
              onChange={(e) => {
                setForm((p) => ({ ...p, village_id: e.target.value }));
                setFieldErrors((p) => ({ ...p, village_id: '' }));
              }}
              error={fieldErrors.village_id}
              required
              disabled={submitting}
            />
            <InputField
              label="Recorded Date"
              name="recorded_date"
              type="date"
              value={form.recorded_date}
              onChange={(e) => {
                setForm((p) => ({ ...p, recorded_date: e.target.value }));
                setFieldErrors((p) => ({ ...p, recorded_date: '' }));
              }}
              error={fieldErrors.recorded_date}
              required
              disabled={submitting}
            />
            <InputField
              label="Rainfall (mm)"
              name="rainfall_mm"
              type="number"
              min="0"
              step="0.1"
              placeholder="e.g. 24.5"
              value={form.rainfall_mm}
              onChange={(e) => {
                setForm((p) => ({ ...p, rainfall_mm: e.target.value }));
                setFieldErrors((p) => ({ ...p, rainfall_mm: '' }));
              }}
              error={fieldErrors.rainfall_mm}
              required
              disabled={submitting}
            />
            <InputField
              label="Notes (Optional)"
              name="notes"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Source or weather note"
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>
    </section>
  );
}
