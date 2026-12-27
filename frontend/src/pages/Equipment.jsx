import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Tractor,
  Wrench,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import ActionMenu from '../components/ActionMenu';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { EQUIPMENT_TYPES, formatLabel } from '../config/bookingOptions';
import { equipmentApi, maintenanceApi } from '../services/api';
import '../components/Equipment.css';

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

const MAINTENANCE_FILTER_OPTIONS = [
  { value: 'under_maintenance', label: 'Under Maintenance' },
  { value: 'open_ticket', label: 'Has Open Service' },
  { value: 'healthy', label: 'No Open Service' },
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

function formatLocalDate(value) {
  if (!value) return '—';
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatCurrency(rate) {
  if (rate === undefined || rate === null || rate === '') return '—';
  const num = Number(rate);
  if (Number.isNaN(num)) return '—';
  return `₹${num.toLocaleString('en-IN')}`;
}

function EquipmentStatus({ status }) {
  const key = String(status || 'available').toLowerCase().replace(/\s+/g, '_');
  return (
    <span className="equip-status">
      <span className={`equip-dot equip-dot--${key}`} aria-hidden="true" />
      <span>{formatLabel(key)}</span>
    </span>
  );
}

export default function Equipment() {
  const [equipment, setEquipment] = useState([]);
  const [maintenanceRows, setMaintenanceRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [maintenanceFilter, setMaintenanceFilter] = useState('');

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Details modal
  const [detailItem, setDetailItem] = useState(null);
  const [detailHistory, setDetailHistory] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const loadEquipment = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, maint] = await Promise.all([
        equipmentApi.list(),
        maintenanceApi.list().catch(() => []),
      ]);
      setEquipment(list);
      setMaintenanceRows(maint);
    } catch (err) {
      setError(err?.message || 'Failed to load equipment.');
      setEquipment([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      equipmentApi.list(),
      maintenanceApi.list().catch(() => []),
    ])
      .then(([list, maint]) => {
        if (!active) return;
        setEquipment(list);
        setMaintenanceRows(maint);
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

  // Track which machines have open maintenance tickets (pending / in_progress)
  const openMaintenanceIds = useMemo(() => {
    const ids = new Set();
    for (const m of maintenanceRows) {
      if (String(m.status || '').toLowerCase() !== 'completed') {
        ids.add(String(m.equipment_id));
      }
    }
    return ids;
  }, [maintenanceRows]);

  // Fleet overview counts from live DB records
  const overview = useMemo(() => {
    let available = 0;
    let inUse = 0;
    let underMaint = 0;
    for (const item of equipment) {
      const s = String(item.status || '').toLowerCase();
      if (s === 'available') available += 1;
      else if (s === 'booked' || s === 'in_use') inUse += 1;
      else if (s === 'maintenance') underMaint += 1;
    }
    return {
      total: equipment.length,
      available,
      inUse,
      underMaint,
    };
  }, [equipment]);

  const filteredEquipment = useMemo(() => {
    const query = search.trim().toLowerCase();
    return equipment.filter((item) => {
      const idStr = String(getEquipmentId(item));
      const itemType = String(item.type || item.equipment_type || '').toLowerCase();
      const itemStatus = String(item.status || '').toLowerCase();
      const hasOpenTicket = openMaintenanceIds.has(idStr);

      if (typeFilter && itemType !== typeFilter.toLowerCase()) return false;
      if (statusFilter && itemStatus !== statusFilter.toLowerCase()) return false;
      if (maintenanceFilter === 'under_maintenance' && itemStatus !== 'maintenance') {
        return false;
      }
      if (maintenanceFilter === 'open_ticket' && !hasOpenTicket) return false;
      if (
        maintenanceFilter === 'healthy' &&
        (itemStatus === 'maintenance' || hasOpenTicket)
      ) {
        return false;
      }
      if (!query) return true;
      return (
        String(item.name || '').toLowerCase().includes(query) ||
        String(item.code || '').toLowerCase().includes(query) ||
        String(item.model || '').toLowerCase().includes(query)
      );
    });
  }, [equipment, search, typeFilter, statusFilter, maintenanceFilter, openMaintenanceIds]);

  const openDetailsModal = async (item) => {
    setDetailItem(item);
    setDetailHistory([]);
    setDetailError('');
    setDetailLoading(true);
    try {
      const history = await maintenanceApi.getHistory(getEquipmentId(item));
      setDetailHistory(history);
    } catch (err) {
      setDetailError(err?.message || 'Failed to load maintenance history.');
    } finally {
      setDetailLoading(false);
    }
  };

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

  const handleQuickStatus = async (item, nextStatus) => {
    setError('');
    setSuccess('');
    try {
      await equipmentApi.updateStatus(getEquipmentId(item), nextStatus);
      setSuccess(
        `Status updated to ${formatLabel(nextStatus)} for ${item.name}${item.code ? ` (${item.code})` : ''}.`
      );
      if (detailItem && getEquipmentId(detailItem) === getEquipmentId(item)) {
        setDetailItem((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      }
      await loadEquipment();
    } catch (err) {
      setError(err?.message || 'Failed to update equipment status.');
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!form.name.trim()) errors.name = 'Equipment name is required.';
    if (!form.type) errors.type = 'Equipment type is required.';
    if (form.rental_rate === '' || Number(form.rental_rate) <= 0) {
      errors.rental_rate = 'Enter a valid rental rate greater than 0.';
    }
    if (!form.rate_unit) errors.rate_unit = 'Select a rental unit.';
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
    {
      key: 'name',
      label: 'Equipment',
      render: (row) => (
        <button
          type="button"
          className="equip-name-btn"
          onClick={() => openDetailsModal(row)}
        >
          {row.name || '—'}
        </button>
      ),
    },
    {
      key: 'code',
      label: 'Asset Code',
      render: (row) => <span className="equip-code">{row.code || '—'}</span>,
    },
    {
      key: 'type',
      label: 'Type',
      render: (row) => formatLabel(row.type || row.equipment_type),
    },
    {
      key: 'model',
      label: 'Model',
      render: (row) => row.model || '—',
    },
    {
      key: 'meter_reading',
      label: 'Meter Reading',
      render: (row) => {
        const reading = row.meter_reading ?? row.meterReading;
        return reading !== undefined && reading !== null ? (
          <span className="equip-num">{reading} hrs</span>
        ) : (
          '—'
        );
      },
    },
    {
      key: 'rental_rate',
      label: 'Rental Rate',
      render: (row) => (
        <span className="equip-num">{formatCurrency(row.rental_rate ?? row.rate)}</span>
      ),
    },
    {
      key: 'rate_unit',
      label: 'Unit',
      render: (row) => {
        const unit = row.rate_unit || row.rental_unit || '';
        return unit ? `per ${unit}` : '—';
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <EquipmentStatus status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const current = String(row.status || '').toLowerCase();
        const items = [
          {
            label: 'View Details',
            icon: Eye,
            onClick: () => openDetailsModal(row),
          },
          {
            label: 'Edit Equipment',
            icon: Pencil,
            onClick: () => openEditModal(row),
          },
          { type: 'separator' },
        ];
        if (current !== 'available') {
          items.push({
            label: 'Mark Available',
            icon: CheckCircle2,
            onClick: () => handleQuickStatus(row, 'available'),
          });
        }
        if (current !== 'maintenance') {
          items.push({
            label: 'Mark Maintenance',
            icon: Wrench,
            onClick: () => handleQuickStatus(row, 'maintenance'),
          });
        }
        return <ActionMenu items={items} label={`Actions for ${row.name} ${row.code || ''}`} />;
      },
    },
  ];

  const historyColumns = [
    {
      key: 'service_date',
      label: 'Date',
      render: (row) => formatLocalDate(row.service_date || row.maintenance_date),
    },
    {
      key: 'service_type',
      label: 'Type',
      render: (row) => formatLabel(row.service_type || row.maintenance_type),
    },
    {
      key: 'description',
      label: 'Description',
      render: (row) => row.description || '—',
    },
    {
      key: 'cost',
      label: 'Cost',
      render: (row) => formatCurrency(row.cost),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => formatLabel(row.status || 'pending'),
    },
  ];

  const hasFilters = Boolean(search || typeFilter || statusFilter || maintenanceFilter);

  return (
    <div className="equip-page">
      <PageHeader
        title="Equipment Inventory"
        description="Manage fleet assets, unique codes, rental rates, live status, and maintenance history."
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

      {/* Compact Fleet Summary Strip */}
      <section className="equip-summary-strip" aria-label="Fleet Overview">
        <div className="equip-summary-cell">
          <span className="equip-summary-label">Total Equipment</span>
          <strong className="equip-summary-num">{loading ? '—' : overview.total}</strong>
          <span className="equip-summary-note">Registered fleet assets</span>
        </div>
        <div className="equip-summary-cell">
          <span className="equip-summary-label">Available</span>
          <strong className="equip-summary-num equip-summary-num--ok">
            {loading ? '—' : overview.available}
          </strong>
          <span className="equip-summary-note">Ready for dispatch</span>
        </div>
        <div className="equip-summary-cell">
          <span className="equip-summary-label">Currently In Use</span>
          <strong className="equip-summary-num equip-summary-num--warn">
            {loading ? '—' : overview.inUse}
          </strong>
          <span className="equip-summary-note">Booked or active in field</span>
        </div>
        <div className="equip-summary-cell">
          <span className="equip-summary-label">Under Maintenance</span>
          <strong className="equip-summary-num equip-summary-num--danger">
            {loading ? '—' : overview.underMaint}
          </strong>
          <span className="equip-summary-note">Unavailable in workshop</span>
        </div>
      </section>

      {/* Equipment Inventory Table */}
      <section className="equip-panel" aria-label="Equipment Inventory">
        <div className="equip-panel-head">
          <div>
            <h3 className="equip-panel-title">Fleet Inventory</h3>
            <p className="equip-panel-subtitle">
              Click any equipment name to inspect details and maintenance history
            </p>
          </div>
          <span className="equip-panel-count">
            {filteredEquipment.length} of {equipment.length} assets
          </span>
        </div>

        <div className="equip-filters">
          <div className="equip-filter-search">
            <InputField
              name="searchEquipment"
              placeholder="Search by equipment name, asset code, or model..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="equip-filter-select">
            <InputField
              name="typeFilter"
              as="select"
              placeholder="All Types"
              options={EQUIPMENT_TYPES}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            />
          </div>
          <div className="equip-filter-select">
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
          <div className="equip-filter-select">
            <InputField
              name="maintenanceFilter"
              as="select"
              placeholder="All Maintenance"
              options={MAINTENANCE_FILTER_OPTIONS}
              value={maintenanceFilter}
              onChange={(e) => setMaintenanceFilter(e.target.value)}
            />
          </div>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                setTypeFilter('');
                setStatusFilter('');
                setMaintenanceFilter('');
              }}
            >
              Clear
            </Button>
          )}
        </div>

        <div className="equip-table-scroll">
          <DataTable
            columns={columns}
            rows={filteredEquipment}
            loading={loading}
            emptyIcon={Tractor}
            emptyTitle="No equipment found"
            emptyDescription={
              hasFilters
                ? 'No equipment matches your current filters.'
                : 'Click "Add Equipment" to add machinery to your fleet.'
            }
          />
        </div>
      </section>

      {/* Equipment Details Modal */}
      <Modal
        isOpen={Boolean(detailItem)}
        title={detailItem?.name || 'Equipment Details'}
        subtitle={
          detailItem?.code
            ? `Asset Code: ${detailItem.code} · ID #${getEquipmentId(detailItem)}`
            : detailItem
            ? `Equipment ID #${getEquipmentId(detailItem)}`
            : undefined
        }
        size="lg"
        onClose={() => setDetailItem(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setDetailItem(null)}>
              Close
            </Button>
            {detailItem && (
              <Button
                variant="primary"
                icon={Pencil}
                onClick={() => {
                  const target = detailItem;
                  setDetailItem(null);
                  openEditModal(target);
                }}
              >
                Edit Equipment
              </Button>
            )}
          </>
        }
      >
        {detailItem && (
          <>
            <div className="equip-detail-grid">
              <div className="equip-detail-item">
                <span className="equip-detail-label">Equipment Name</span>
                <span className="equip-detail-value">{detailItem.name || '—'}</span>
              </div>
              <div className="equip-detail-item">
                <span className="equip-detail-label">Asset Code</span>
                <span className="equip-detail-value equip-code">
                  {detailItem.code || '—'}
                </span>
              </div>
              <div className="equip-detail-item">
                <span className="equip-detail-label">Equipment Type</span>
                <span className="equip-detail-value">
                  {formatLabel(detailItem.type || detailItem.equipment_type)}
                </span>
              </div>
              <div className="equip-detail-item">
                <span className="equip-detail-label">Model</span>
                <span className="equip-detail-value">{detailItem.model || '—'}</span>
              </div>
              <div className="equip-detail-item">
                <span className="equip-detail-label">Rental Rate</span>
                <span className="equip-detail-value">
                  {formatCurrency(detailItem.rental_rate ?? detailItem.rate)}
                  {detailItem.rate_unit || detailItem.rental_unit
                    ? ` / ${detailItem.rate_unit || detailItem.rental_unit}`
                    : ''}
                </span>
              </div>
              <div className="equip-detail-item">
                <span className="equip-detail-label">Current Meter Reading</span>
                <span className="equip-detail-value">
                  {detailItem.meter_reading != null ? `${detailItem.meter_reading} hrs` : '—'}
                </span>
              </div>
              <div className="equip-detail-item">
                <span className="equip-detail-label">Current Status</span>
                <EquipmentStatus status={detailItem.status} />
              </div>
            </div>

            <h4 className="equip-detail-section-title">Maintenance History</h4>
            <DataTable
              columns={historyColumns}
              rows={detailHistory}
              loading={detailLoading}
              error={detailError || null}
              emptyIcon={Wrench}
              emptyTitle="No maintenance history"
              emptyDescription="Maintenance records for this machine will appear here."
            />
          </>
        )}
      </Modal>

      {/* Add / Edit Equipment Modal */}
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
              placeholder="e.g. Tractor"
              required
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
              label="Asset Code"
              name="code"
              value={form.code}
              onChange={handleFieldChange}
              placeholder="e.g. TR-001"
              disabled={submitting}
            />
            <InputField
              label="Model"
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
              placeholder="e.g. 1000"
              required
              disabled={submitting}
            />
            <InputField
              label="Rental Unit"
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
              label="Initial Meter Reading (Hours)"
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
            <InputField
              label="Status"
              name="status"
              as="select"
              options={STATUS_OPTIONS}
              value={form.status}
              onChange={handleFieldChange}
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
