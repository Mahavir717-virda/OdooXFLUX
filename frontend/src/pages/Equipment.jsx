import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, RefreshCw, Tractor } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { equipmentApi } from '../services/api';

import { EQUIPMENT_TYPES, formatLabel } from '../config/bookingOptions';

const RATE_UNITS = [
  { value: 'hour', label: 'Per Hour' },
  { value: 'acre', label: 'Per Acre' },
  { value: 'day', label: 'Per Day' },
];

const STATUS_OPTIONS = [
  { value: 'available', label: 'Available' },
  { value: 'booked', label: 'Booked' },
  { value: 'in_use', label: 'In Use' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'retired', label: 'Retired' },
];

const EMPTY_FORM = {
  code: '',
  name: '',
  type: 'tractor',
  model: '',
  rental_rate: '',
  rate_unit: 'hour',
  status: 'available',
  meter_reading: '',
};

function getEquipmentId(row) {
  return row?.id ?? row?._id;
}

export default function Equipment() {
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadEquipment = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await equipmentApi.list();
      setEquipment(list);
    } catch (err) {
      setError(err?.message || 'Failed to load equipment.');
      setEquipment([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    equipmentApi
      .list()
      .then((list) => {
        if (active) setEquipment(list);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load equipment.');
        setEquipment([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredEquipment = useMemo(() => {
    const query = search.trim().toLowerCase();
    return equipment.filter((item) => {
      const itemType = item.type || item.category || '';
      const itemStatus = item.status || '';
      if (typeFilter && itemType.toLowerCase() !== typeFilter.toLowerCase()) return false;
      if (statusFilter && itemStatus.toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (!query) return true;
      return (
        String(item.name || '').toLowerCase().includes(query) ||
        String(item.code || '').toLowerCase().includes(query) ||
        String(item.model || '').toLowerCase().includes(query)
      );
    });
  }, [equipment, search, typeFilter, statusFilter]);

  const openAddModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setForm({
      code: item.code || '',
      name: item.name || '',
      type: String(item.type || item.equipment_type || 'tractor').toLowerCase(),
      model: item.model || '',
      rental_rate: item.rental_rate ?? item.rate ?? '',
      rate_unit: String(item.rate_unit || item.rental_unit || 'hour').toLowerCase(),
      status: String(item.status || 'available').toLowerCase(),
      meter_reading: item.meter_reading ?? item.meterReading ?? '',
    });
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!form.name.trim()) errors.name = 'Equipment name is required.';
    if (!form.type) errors.type = 'Equipment type is required.';
    if (form.rental_rate === '' || Number(form.rental_rate) <= 0) {
      errors.rental_rate = 'Enter a valid rental rate greater than 0.';
    }
    if (!form.rate_unit) errors.rate_unit = 'Select a billing unit.';
    if (form.meter_reading !== '' && Number(form.meter_reading) < 0) {
      errors.meter_reading = 'Meter reading cannot be negative.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    if (formError) setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');

    const payload = {
      code: form.code.trim() || undefined,
      name: form.name.trim(),
      type: form.type,
      model: form.model.trim() || undefined,
      rental_rate: Number(form.rental_rate),
      rate_unit: form.rate_unit,
      status: form.status,
      meter_reading: form.meter_reading === '' ? 0 : Number(form.meter_reading),
    };

    try {
      if (editingItem) {
        await equipmentApi.update(getEquipmentId(editingItem), payload);
        setSuccess('Equipment updated successfully.');
      } else {
        await equipmentApi.create(payload);
        setSuccess('Equipment added successfully.');
      }
      setFormOpen(false);
      await loadEquipment();
    } catch (err) {
      setFormError(err?.message || 'Failed to save equipment.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    { key: 'code', label: 'Code', render: (row) => row.code || '—' },
    { key: 'name', label: 'Equipment Name' },
    {
      key: 'type',
      label: 'Type',
      render: (row) => formatLabel(row.type || row.equipment_type || row.category),
    },
    {
      key: 'rental_rate',
      label: 'Rental Rate',
      render: (row) => {
        const rate = row.rental_rate ?? row.rate;
        const unit = row.rate_unit || row.unit || '';
        return rate !== undefined && rate !== null ? `₹${rate} / ${unit || 'unit'}` : '—';
      },
    },
    {
      key: 'meter_reading',
      label: 'Meter Reading',
      render: (row) => {
        const reading = row.meter_reading ?? row.meterReading;
        return reading !== undefined && reading !== null ? `${reading} hrs` : '—';
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Available'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            title="Edit equipment"
            aria-label={`Edit ${row.name}`}
            onClick={() => openEditModal(row)}
          >
            <Pencil size={15} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Equipment"
        description="Manage tractors, harvesters, attachments, rental rates, status, and meter readings."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadEquipment} disabled={loading}>
              Refresh
            </Button>
            <Button variant="primary" icon={Plus} onClick={openAddModal}>
              Add Equipment
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadEquipment} />}

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchEquipment"
              placeholder="Search by name, code, or model..."
              className="filter-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <InputField
              name="typeFilter"
              as="select"
              placeholder="All Types"
              options={EQUIPMENT_TYPES}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={filteredEquipment}
          loading={loading}
          emptyIcon={Tractor}
          emptyTitle="No equipment found"
          emptyDescription={
            search || typeFilter || statusFilter
              ? 'No equipment matches your current filters.'
              : 'Click "Add Equipment" to add machinery to your fleet.'
          }
        />
      </section>

      <Modal
        isOpen={formOpen}
        title={editingItem ? 'Edit Equipment' : 'Add Equipment'}
        subtitle="Fields marked with * are required."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="equipment-form" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingItem ? 'Update Equipment' : 'Save Equipment'}
            </Button>
          </>
        }
      >
        <form id="equipment-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Equipment Name"
              name="name"
              value={form.name}
              onChange={handleFieldChange}
              error={fieldErrors.name}
              placeholder="e.g. Mahindra 575 DI"
              required
              disabled={submitting}
            />
            <InputField
              label="Asset Code"
              name="code"
              value={form.code}
              onChange={handleFieldChange}
              placeholder="e.g. TR-001"
              disabled={submitting}
            />
            <InputField
              label="Equipment Type"
              name="type"
              as="select"
              options={EQUIPMENT_TYPES}
              value={form.type}
              onChange={handleFieldChange}
              error={fieldErrors.type}
              required
              disabled={submitting}
            />
            <InputField
              label="Model / HP"
              name="model"
              value={form.model}
              onChange={handleFieldChange}
              placeholder="e.g. 45 HP"
              disabled={submitting}
            />
            <InputField
              label="Rental Rate (₹)"
              name="rental_rate"
              type="number"
              min="0"
              step="1"
              value={form.rental_rate}
              onChange={handleFieldChange}
              error={fieldErrors.rental_rate}
              placeholder="e.g. 800"
              required
              disabled={submitting}
            />
            <InputField
              label="Rate Unit"
              name="rate_unit"
              as="select"
              options={RATE_UNITS}
              value={form.rate_unit}
              onChange={handleFieldChange}
              error={fieldErrors.rate_unit}
              required
              disabled={submitting}
            />
            <InputField
              label="Current Status"
              name="status"
              as="select"
              options={STATUS_OPTIONS}
              value={form.status}
              onChange={handleFieldChange}
              disabled={submitting}
            />
            <InputField
              label="Meter Reading (Hours)"
              name="meter_reading"
              type="number"
              min="0"
              step="0.1"
              value={form.meter_reading}
              onChange={handleFieldChange}
              error={fieldErrors.meter_reading}
              placeholder="0"
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
