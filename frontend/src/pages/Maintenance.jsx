import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import ActionMenu from '../components/ActionMenu';
import SparePartsPanel from '../components/SparePartsPanel';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { EQUIPMENT_TYPES, formatLabel } from '../config/bookingOptions';
import { equipmentApi, maintenanceApi, sparePartsApi } from '../services/api';
import '../components/Maintenance.css';

function getId(item) {
  return item?.id ?? item?._id;
}

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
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

function formatEquipment(row) {
  const name = row?.equipment_name || row?.equipment?.name || row?.name;
  const code = row?.equipment_code || row?.equipment?.code || row?.code;
  if (!name) return '—';
  return code ? `${name} (${code})` : name;
}

function eventLabel(row) {
  const type = String(row.service_type || row.maintenance_type || '').toLowerCase();
  const status = String(row.status || '').toLowerCase();
  if (status === 'completed') return `${formatLabel(type)} completed`;
  if (type === 'breakdown') return 'Breakdown reported';
  if (type === 'inspection') {
    return status === 'in_progress' ? 'Inspection started' : 'Inspection scheduled';
  }
  if (type === 'repair') {
    return status === 'in_progress' ? 'Repair in progress' : 'Repair scheduled';
  }
  return status === 'in_progress' ? 'Service in progress' : 'Maintenance scheduled';
}

function eventTone(row) {
  const type = String(row.service_type || row.maintenance_type || '').toLowerCase();
  const status = String(row.status || '').toLowerCase();
  if (status === 'completed') return 'ok';
  if (type === 'breakdown') return 'terracotta';
  if (status === 'in_progress' || type === 'repair') return 'amber';
  if (type === 'inspection') return 'olive';
  return 'amber';
}

const SERVICE_TYPES = [
  { value: 'regular_service', label: 'Regular Service' },
  { value: 'repair', label: 'Repair' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'breakdown', label: 'Breakdown' },
];

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

const HEALTH_STATUS_FILTERS = [
  { value: 'available', label: 'Available' },
  { value: 'maintenance', label: 'Under Maintenance' },
  { value: 'booked', label: 'Booked / In Use' },
  { value: 'retired', label: 'Retired' },
];

const SERVICE_DUE_FILTERS = [
  { value: 'due', label: 'Service Due' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'none', label: 'No Threshold Set' },
];

const EMPTY_FORM = {
  equipment_id: '',
  service_type: 'regular_service',
  engine_hour_reading: '',
  next_service_threshold: '',
  cost: '',
  service_date: '',
  status: 'pending',
  description: '',
};

export default function Maintenance() {
  const [activeTab, setActiveTab] = useState('maintenance');
  const [records, setRecords] = useState([]);
  const [alerts, setAlerts] = useState({
    under_maintenance: [],
    upcoming_services: [],
    breakdowns: [],
    affected_bookings: [],
  });
  const [equipmentList, setEquipmentList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Equipment health table filters
  const [typeFilter, setTypeFilter] = useState('');
  const [healthStatusFilter, setHealthStatusFilter] = useState('');
  const [serviceDueFilter, setServiceDueFilter] = useState('');

  // Add / Edit / Breakdown modal
  const [modalMode, setModalMode] = useState(null); // 'maintenance' | 'breakdown' | 'edit' | null
  const [editingRecord, setEditingRecord] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Service history modal
  const [historyEquipment, setHistoryEquipment] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  // Use spare part modal
  const [partModalRow, setPartModalRow] = useState(null);
  const [partsList, setPartsList] = useState([]);
  const [partForm, setPartForm] = useState({ spare_part_id: '', quantity_used: '1' });
  const [partErrors, setPartErrors] = useState({});
  const [partError, setPartError] = useState('');
  const [usingPart, setUsingPart] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recList, eqList, alertData, spareList] = await Promise.all([
        maintenanceApi.list(),
        equipmentApi.list(),
        maintenanceApi.getAlerts(),
        sparePartsApi.list(),
      ]);
      setRecords(recList);
      setEquipmentList(eqList);
      setPartsList(spareList);
      setAlerts({
        under_maintenance: alertData?.under_maintenance || [],
        upcoming_services: alertData?.upcoming_services || [],
        breakdowns: alertData?.breakdowns || [],
        affected_bookings: alertData?.affected_bookings || [],
      });
    } catch (err) {
      setError(err?.message || 'Failed to load maintenance data.');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      maintenanceApi.list(),
      equipmentApi.list(),
      maintenanceApi.getAlerts(),
      sparePartsApi.list(),
    ])
      .then(([recList, eqList, alertData, spareList]) => {
        if (!active) return;
        setRecords(recList);
        setEquipmentList(eqList);
        setPartsList(spareList);
        setAlerts({
          under_maintenance: alertData?.under_maintenance || [],
          upcoming_services: alertData?.upcoming_services || [],
          breakdowns: alertData?.breakdowns || [],
          affected_bookings: alertData?.affected_bookings || [],
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load maintenance data.');
        setRecords([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openModal = (mode, prefillEquipmentId = '') => {
    setEditingRecord(null);
    setModalMode(mode);
    setForm({
      ...EMPTY_FORM,
      equipment_id: prefillEquipmentId ? String(prefillEquipmentId) : '',
      service_type: mode === 'breakdown' ? 'breakdown' : 'regular_service',
      service_date: getTodayIST(),
    });
    setFieldErrors({});
    setFormError('');
  };

  const openEditModal = (row) => {
    setEditingRecord(row);
    setModalMode('edit');
    setForm({
      equipment_id: String(row.equipment_id ?? ''),
      service_type: String(
        row.service_type || row.maintenance_type || 'regular_service'
      ).toLowerCase(),
      engine_hour_reading: row.engine_hour_reading ?? row.meter_reading ?? '',
      next_service_threshold:
        row.next_service_threshold ?? row.next_service_hours ?? '',
      cost: row.cost ?? '',
      service_date:
        formatLocalDate(row.service_date || row.maintenance_date) === '—'
          ? getTodayIST()
          : formatLocalDate(row.service_date || row.maintenance_date),
      status: String(row.status || 'pending').toLowerCase(),
      description: row.description || '',
    });
    setFieldErrors({});
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (modalMode !== 'edit' && !form.equipment_id) errors.equipment_id = 'Select equipment.';
    if (modalMode !== 'breakdown' && !form.service_type) errors.service_type = 'Select service type.';
    if (!form.service_date) errors.service_date = 'Select maintenance date.';
    if (form.engine_hour_reading === '' || form.engine_hour_reading === null) {
      errors.engine_hour_reading = 'Enter engine-hour reading.';
    } else if (Number(form.engine_hour_reading) < 0) {
      errors.engine_hour_reading = 'Cannot be negative.';
    }
    if (form.next_service_threshold === '' || form.next_service_threshold === null) {
      errors.next_service_threshold = 'Enter next service threshold.';
    } else if (Number(form.next_service_threshold) < 0) {
      errors.next_service_threshold = 'Cannot be negative.';
    }
    if (form.cost === '' || form.cost === null) {
      errors.cost = 'Enter maintenance cost.';
    } else if (Number(form.cost) < 0) {
      errors.cost = 'Cost cannot be negative.';
    }
    if (!form.status) errors.status = 'Select status.';
    if (!form.description.trim()) {
      errors.description = 'Enter maintenance details / issue description.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');

    const payload = {
      equipment_id: form.equipment_id,
      maintenance_type: modalMode === 'breakdown' ? 'breakdown' : form.service_type,
      service_type: modalMode === 'breakdown' ? 'breakdown' : form.service_type,
      engine_hour_reading: Number(form.engine_hour_reading),
      next_service_threshold: Number(form.next_service_threshold),
      cost: Number(form.cost),
      maintenance_date: form.service_date,
      service_date: form.service_date,
      status: form.status,
      description: form.description.trim(),
    };

    try {
      if (modalMode === 'edit' && editingRecord) {
        await maintenanceApi.update(getId(editingRecord), payload);
        setSuccess('Maintenance record updated.');
      } else if (modalMode === 'breakdown') {
        await maintenanceApi.reportBreakdown(payload);
        setSuccess('Breakdown reported successfully.');
      } else {
        await maintenanceApi.create(payload);
        setSuccess('Maintenance record added.');
      }
      setModalMode(null);
      setEditingRecord(null);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to save record.');
    } finally {
      setSubmitting(false);
    }
  };

  const openHistory = async (row) => {
    const eqId = row.equipment_id ?? row.equipment?.id ?? getId(row);
    setHistoryEquipment(
      formatEquipment(row) !== '—' ? formatEquipment(row) : `Equipment #${eqId}`
    );
    setHistoryRows([]);
    setHistoryError('');
    if (!eqId) return;
    setHistoryLoading(true);
    try {
      const list = await maintenanceApi.getHistory(eqId);
      setHistoryRows(list);
    } catch (err) {
      setHistoryError(err?.message || 'Failed to load service history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const openUsePart = async (row) => {
    setPartModalRow(row);
    setPartForm({ spare_part_id: '', quantity_used: '1' });
    setPartErrors({});
    setPartError('');
    try {
      setPartsList(await sparePartsApi.list());
    } catch (err) {
      setPartError(err?.message || 'Failed to load spare parts.');
    }
  };

  const markCompleted = async (row) => {
    try {
      await maintenanceApi.update(getId(row), { status: 'completed' });
      setSuccess('Maintenance marked completed.');
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to update status.');
    }
  };

  const handleUsePartSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!partForm.spare_part_id) errors.spare_part_id = 'Select a spare part.';
    const qty = Number(partForm.quantity_used);
    if (partForm.quantity_used === '' || !Number.isFinite(qty) || qty <= 0) {
      errors.quantity_used = 'Enter a positive quantity.';
    } else {
      const selected = partsList.find(
        (p) => String(getId(p)) === String(partForm.spare_part_id)
      );
      if (selected && qty > Number(selected.quantity ?? 0)) {
        errors.quantity_used = `Only ${selected.quantity} ${selected.unit || 'pcs'} in stock.`;
      }
    }
    setPartErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setUsingPart(true);
    setPartError('');
    setSuccess('');
    try {
      await maintenanceApi.usePart(getId(partModalRow), partForm);
      setSuccess('Spare part usage recorded and stock updated.');
      setPartModalRow(null);
      await loadData();
    } catch (err) {
      setPartError(err?.message || 'Failed to record spare part usage.');
    } finally {
      setUsingPart(false);
    }
  };

  // Build real Equipment Health rows from live equipment + maintenance + upcoming_services APIs
  const equipmentHealthRows = useMemo(() => {
    const latestByEq = new Map();
    for (const r of records) {
      const key = String(r.equipment_id);
      const prev = latestByEq.get(key);
      const rDate = formatLocalDate(r.service_date || r.maintenance_date);
      const prevDate = prev ? formatLocalDate(prev.service_date || prev.maintenance_date) : '';
      if (!prev || rDate > prevDate || (rDate === prevDate && Number(r.id) > Number(prev.id))) {
        latestByEq.set(key, r);
      }
    }

    const upcomingByEq = new Map();
    for (const u of alerts.upcoming_services) {
      const key = String(u.equipment_id);
      if (!upcomingByEq.has(key)) upcomingByEq.set(key, u);
    }

    return equipmentList.map((eq) => {
      const idKey = String(getId(eq));
      const lastRec = latestByEq.get(idKey) || null;
      const upcoming = upcomingByEq.get(idKey) || null;
      const nextThreshold =
        upcoming?.next_service_hours ?? lastRec?.next_service_threshold ?? null;
      const isDue = upcoming ? Boolean(upcoming.is_due) : false;
      const serviceState = upcoming ? (isDue ? 'due' : 'upcoming') : 'none';
      return {
        ...eq,
        equipment_id: getId(eq),
        equipment_name: eq.name,
        equipment_code: eq.code,
        last_maintenance_date: lastRec
          ? formatLocalDate(lastRec.service_date || lastRec.maintenance_date)
          : null,
        next_service_hours: nextThreshold,
        service_state: serviceState,
        is_due: isDue,
      };
    });
  }, [equipmentList, records, alerts.upcoming_services]);

  const filteredHealthRows = useMemo(() => {
    return equipmentHealthRows.filter((row) => {
      if (typeFilter && String(row.equipment_type).toLowerCase() !== typeFilter) {
        return false;
      }
      if (healthStatusFilter) {
        const s = String(row.status || '').toLowerCase();
        if (healthStatusFilter === 'booked') {
          if (!['booked', 'in_use'].includes(s)) return false;
        } else if (s !== healthStatusFilter) {
          return false;
        }
      }
      if (serviceDueFilter && row.service_state !== serviceDueFilter) {
        return false;
      }
      return true;
    });
  }, [equipmentHealthRows, typeFilter, healthStatusFilter, serviceDueFilter]);

  const completedCount = useMemo(
    () => records.filter((r) => String(r.status || '').toLowerCase() === 'completed').length,
    [records]
  );

  // Chronological timeline (newest first, strictly from real DB records)
  const timelineRecords = useMemo(() => {
    return [...records].sort((a, b) => {
      const da = formatLocalDate(a.service_date || a.maintenance_date);
      const db = formatLocalDate(b.service_date || b.maintenance_date);
      if (db !== da) return db.localeCompare(da);
      return Number(b.id ?? 0) - Number(a.id ?? 0);
    });
  }, [records]);

  // Map affected bookings per equipment_id for breakdown alert cards
  const affectedByEq = useMemo(() => {
    const map = new Map();
    for (const row of alerts.affected_bookings) {
      const key = String(row.equipment_id);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
    }
    return map;
  }, [alerts.affected_bookings]);

  const healthColumns = [
    {
      key: 'name',
      label: 'Equipment',
      render: (row) => <span className="maint-equip-name">{row.name || '—'}</span>,
    },
    {
      key: 'code',
      label: 'Asset Code',
      render: (row) => <span className="maint-code">{row.code || '—'}</span>,
    },
    {
      key: 'equipment_type',
      label: 'Type',
      render: (row) => formatLabel(row.equipment_type),
    },
    {
      key: 'meter_reading',
      label: 'Meter Reading',
      render: (row) =>
        row.meter_reading != null ? (
          <span className="maint-num">{row.meter_reading} hrs</span>
        ) : (
          '—'
        ),
    },
    {
      key: 'last_maintenance_date',
      label: 'Last Maintenance',
      render: (row) => (
        <span className="maint-num">{row.last_maintenance_date || '—'}</span>
      ),
    },
    {
      key: 'next_service_hours',
      label: 'Next Service',
      render: (row) => {
        if (row.next_service_hours == null) return '—';
        return (
          <span className="maint-status">
            <span
              className={`maint-dot ${row.is_due ? 'maint-dot--terracotta' : 'maint-dot--amber'}`}
              aria-hidden="true"
            />
            <span className="maint-num">{row.next_service_hours} hrs</span>
          </span>
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => {
        const s = String(row.status || 'available').toLowerCase();
        const dot =
          s === 'maintenance'
            ? 'maint-dot--terracotta'
            : ['booked', 'in_use'].includes(s)
            ? 'maint-dot--amber'
            : s === 'retired'
            ? ''
            : 'maint-dot--ok';
        return (
          <span className="maint-status">
            <span className={`maint-dot ${dot}`} aria-hidden="true" />
            <span>{formatLabel(s)}</span>
          </span>
        );
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <ActionMenu
          label="Equipment maintenance actions"
          items={[
            {
              label: 'Schedule Maintenance',
              icon: Plus,
              onClick: () => openModal('maintenance', getId(row)),
            },
            {
              label: 'Report Breakdown',
              icon: AlertTriangle,
              variant: 'destructive',
              onClick: () => openModal('breakdown', getId(row)),
            },
            { type: 'separator' },
            {
              label: 'Service History',
              icon: History,
              onClick: () => openHistory(row),
            },
          ]}
        />
      ),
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
    { key: 'description', label: 'Details', render: (row) => row.description || '—' },
    {
      key: 'engine_hour_reading',
      label: 'Meter',
      render: (row) =>
        row.engine_hour_reading != null ? `${row.engine_hour_reading} hrs` : '—',
    },
    {
      key: 'cost',
      label: 'Cost',
      render: (row) => (row.cost != null ? `₹${row.cost}` : '—'),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => formatLabel(row.status || 'pending'),
    },
  ];

  const equipmentOptions = equipmentList.map((eq) => ({
    value: String(getId(eq)),
    label: eq.code ? `${eq.name} (${eq.code})` : eq.name,
  }));

  return (
    <div className="maint-page">
      <PageHeader
        title="Workshop & Maintenance"
        description="Equipment health, breakdown alerts, chronological service activity, and spare parts stock."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadData} disabled={loading}>
              Refresh
            </Button>
            <Button variant="danger" icon={AlertTriangle} onClick={() => openModal('breakdown')}>
              Report Breakdown
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => openModal('maintenance')}>
              Add Maintenance
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      {/* Compact Workshop Overview Strip */}
      <section className="maint-summary-strip" aria-label="Workshop Overview">
        <div className="maint-summary-cell">
          <span className="maint-summary-label">Under Maintenance</span>
          <strong className="maint-summary-num maint-summary-num--danger">
            {loading ? '—' : alerts.under_maintenance.length}
          </strong>
          <span className="maint-summary-note">Machines unavailable</span>
        </div>
        <div className="maint-summary-cell">
          <span className="maint-summary-label">Open Breakdowns</span>
          <strong className="maint-summary-num maint-summary-num--danger">
            {loading ? '—' : alerts.breakdowns.length}
          </strong>
          <span className="maint-summary-note">Unresolved breakdown reports</span>
        </div>
        <div className="maint-summary-cell">
          <span className="maint-summary-label">Upcoming Services</span>
          <strong className="maint-summary-num maint-summary-num--warn">
            {loading ? '—' : alerts.upcoming_services.length}
          </strong>
          <span className="maint-summary-note">Tracked by service threshold</span>
        </div>
        <div className="maint-summary-cell">
          <span className="maint-summary-label">Completed Records</span>
          <strong className="maint-summary-num maint-summary-num--ok">
            {loading ? '—' : completedCount}
          </strong>
          <span className="maint-summary-note">Logged workshop jobs</span>
        </div>
      </section>

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'maintenance' ? 'active' : ''}`}
          onClick={() => setActiveTab('maintenance')}
        >
          Workshop Overview
        </button>
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'spare-parts' ? 'active' : ''}`}
          onClick={() => setActiveTab('spare-parts')}
        >
          Spare Parts
        </button>
      </div>

      {activeTab === 'maintenance' ? (
        <>
          {/* Actionable Breakdown Alerts */}
          <section className="maint-panel" aria-label="Breakdown Alerts">
            <div className="maint-panel-head">
              <div>
                <h3 className="maint-panel-title">Breakdown Alerts</h3>
                <p className="maint-panel-subtitle">
                  Open breakdowns and affected customer bookings
                </p>
              </div>
              <span className="maint-panel-count">
                {alerts.breakdowns.length} open
              </span>
            </div>

            {alerts.breakdowns.length === 0 ? (
              <div className="maint-empty">
                No open breakdown reports. All reported breakdowns are resolved.
              </div>
            ) : (
              <div className="maint-alerts-list">
                {alerts.breakdowns.map((b) => {
                  const impacted = affectedByEq.get(String(b.equipment_id)) || [];
                  const farmerNames = [
                    ...new Set(impacted.map((x) => x.farmer_name).filter(Boolean)),
                  ];
                  return (
                    <div className="maint-alert-row" key={getId(b)}>
                      <div className="maint-alert-main">
                        <div className="maint-alert-top">
                          <span className="maint-equip-name">{b.equipment_name || '—'}</span>
                          {b.equipment_code && (
                            <span className="maint-code">{b.equipment_code}</span>
                          )}
                          <span className="maint-status">
                            <span className="maint-dot maint-dot--terracotta" aria-hidden="true" />
                            <span>{formatLabel(b.status || 'pending')}</span>
                          </span>
                        </div>
                        <span className="maint-alert-desc">
                          {b.description || 'No description provided.'}
                        </span>
                        <div className="maint-alert-meta">
                          <span>Reported {formatLocalDate(b.service_date || b.maintenance_date)}</span>
                          <span>
                            Affected bookings: {impacted.length}
                            {farmerNames.length > 0 ? ` (${farmerNames.join(', ')})` : ''}
                          </span>
                        </div>
                      </div>
                      <div className="maint-alert-actions">
                        {impacted.length > 0 && (
                          <Link to="/bookings" className="maint-inline-link">
                            View Bookings
                          </Link>
                        )}
                        <ActionMenu
                          label="Breakdown actions"
                          items={[
                            {
                              label: 'Edit',
                              icon: Pencil,
                              onClick: () => openEditModal(b),
                            },
                            {
                              label: 'Mark Completed',
                              icon: CheckCircle2,
                              onClick: () => markCompleted(b),
                            },
                            {
                              label: 'Use Part',
                              icon: Package,
                              onClick: () => openUsePart(b),
                            },
                            { type: 'separator' },
                            {
                              label: 'Service History',
                              icon: History,
                              onClick: () => openHistory(b),
                            },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Equipment Health Table + Filters */}
          <section className="maint-panel" aria-label="Equipment Health">
            <div className="maint-panel-head">
              <div>
                <h3 className="maint-panel-title">Equipment Health</h3>
                <p className="maint-panel-subtitle">
                  Current meter readings, last service date, and next service threshold
                </p>
              </div>
              <span className="maint-panel-count">
                {filteredHealthRows.length} of {equipmentHealthRows.length} machines
              </span>
            </div>

            <div className="maint-filters">
              <div className="maint-filter-item">
                <InputField
                  name="healthTypeFilter"
                  as="select"
                  placeholder="All Equipment Types"
                  options={EQUIPMENT_TYPES}
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                />
              </div>
              <div className="maint-filter-item">
                <InputField
                  name="healthStatusFilter"
                  as="select"
                  placeholder="All Statuses"
                  options={HEALTH_STATUS_FILTERS}
                  value={healthStatusFilter}
                  onChange={(e) => setHealthStatusFilter(e.target.value)}
                />
              </div>
              <div className="maint-filter-item">
                <InputField
                  name="healthDueFilter"
                  as="select"
                  placeholder="All Service States"
                  options={SERVICE_DUE_FILTERS}
                  value={serviceDueFilter}
                  onChange={(e) => setServiceDueFilter(e.target.value)}
                />
              </div>
              {(typeFilter || healthStatusFilter || serviceDueFilter) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTypeFilter('');
                    setHealthStatusFilter('');
                    setServiceDueFilter('');
                  }}
                >
                  Clear Filters
                </Button>
              )}
            </div>

            <div className="maint-table-scroll">
              <DataTable
                columns={healthColumns}
                rows={filteredHealthRows}
                loading={loading}
                emptyIcon={Wrench}
                emptyTitle="No matching equipment"
                emptyDescription="Adjust filters or add maintenance records to track fleet health."
              />
            </div>
          </section>

          {/* Chronological Workshop Activity Timeline */}
          <section className="maint-panel" aria-label="Maintenance Timeline">
            <div className="maint-panel-head">
              <div>
                <h3 className="maint-panel-title">Maintenance Timeline</h3>
                <p className="maint-panel-subtitle">
                  Chronological workshop log of breakdowns, inspections, repairs, and completed services
                </p>
              </div>
              <span className="maint-panel-count">
                {timelineRecords.length} {timelineRecords.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            {timelineRecords.length === 0 ? (
              <div className="maint-empty">
                No workshop activity logged yet. Use Add Maintenance or Report Breakdown to start tracking.
              </div>
            ) : (
              <div className="maint-timeline">
                {timelineRecords.map((row) => {
                  const tone = eventTone(row);
                  const items = [
                    {
                      label: 'Edit',
                      icon: Pencil,
                      onClick: () => openEditModal(row),
                    },
                  ];
                  if (String(row.status || '').toLowerCase() !== 'completed') {
                    items.push({
                      label: 'Complete',
                      icon: CheckCircle2,
                      onClick: () => markCompleted(row),
                    });
                  }
                  items.push(
                    {
                      label: 'Use Part',
                      icon: Package,
                      onClick: () => openUsePart(row),
                    },
                    { type: 'separator' },
                    {
                      label: 'History',
                      icon: History,
                      onClick: () => openHistory(row),
                    }
                  );

                  return (
                    <div className="maint-tl-item" key={getId(row)}>
                      <span className="maint-tl-date">
                        {formatLocalDate(row.service_date || row.maintenance_date)}
                      </span>
                      <div className="maint-tl-axis" aria-hidden="true">
                        <span className={`maint-dot maint-dot--${tone}`} />
                      </div>
                      <div className="maint-tl-content">
                        <div className="maint-tl-head">
                          <span className="maint-tl-event">{eventLabel(row)}</span>
                          <span className="maint-equip-name">
                            {row.equipment_name || '—'}
                          </span>
                          {row.equipment_code && (
                            <span className="maint-code">{row.equipment_code}</span>
                          )}
                        </div>
                        {row.description && (
                          <span className="maint-tl-desc">{row.description}</span>
                        )}
                        <div className="maint-tl-meta">
                          <span>Type: {formatLabel(row.service_type || row.maintenance_type)}</span>
                          <span>Status: {formatLabel(row.status || 'pending')}</span>
                          {row.engine_hour_reading != null && (
                            <span>Meter: {row.engine_hour_reading} hrs</span>
                          )}
                          {row.next_service_threshold != null && (
                            <span>Next: {row.next_service_threshold} hrs</span>
                          )}
                          {row.cost != null && <span>Cost: ₹{row.cost}</span>}
                        </div>
                      </div>
                      <ActionMenu items={items} label="Maintenance record actions" />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        <SparePartsPanel />
      )}

      {/* Add / Edit Maintenance / Breakdown Modal */}
      <Modal
        isOpen={Boolean(modalMode)}
        title={
          modalMode === 'edit'
            ? 'Edit Maintenance Record'
            : modalMode === 'breakdown'
            ? 'Report Equipment Breakdown'
            : 'Add Maintenance Record'
        }
        subtitle="Fields marked with * are required."
        onClose={() => {
          if (!submitting) {
            setModalMode(null);
            setEditingRecord(null);
          }
        }}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setModalMode(null);
                setEditingRecord(null);
              }}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="maintenance-form"
              variant={modalMode === 'breakdown' ? 'danger' : 'primary'}
              disabled={submitting}
            >
              {submitting
                ? 'Saving...'
                : modalMode === 'edit'
                ? 'Update Record'
                : modalMode === 'breakdown'
                ? 'Submit Breakdown'
                : 'Save Record'}
            </Button>
          </>
        }
      >
        <form id="maintenance-form" onSubmit={handleSubmit} noValidate>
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
              onChange={(e) => {
                setForm((p) => ({ ...p, equipment_id: e.target.value }));
                setFieldErrors((p) => ({ ...p, equipment_id: '' }));
              }}
              error={fieldErrors.equipment_id}
              required
              disabled={submitting || modalMode === 'edit'}
            />
            {modalMode !== 'breakdown' && (
              <InputField
                label="Service Type"
                name="service_type"
                as="select"
                options={SERVICE_TYPES}
                value={form.service_type}
                onChange={(e) => {
                  setForm((p) => ({ ...p, service_type: e.target.value }));
                  setFieldErrors((p) => ({ ...p, service_type: '' }));
                }}
                error={fieldErrors.service_type}
                required
                disabled={submitting}
              />
            )}
            <InputField
              label="Maintenance Date"
              name="service_date"
              type="date"
              value={form.service_date}
              onChange={(e) => {
                setForm((p) => ({ ...p, service_date: e.target.value }));
                setFieldErrors((p) => ({ ...p, service_date: '' }));
              }}
              error={fieldErrors.service_date}
              required
              disabled={submitting}
            />
            <InputField
              label="Engine-Hour Reading"
              name="engine_hour_reading"
              type="number"
              min="0"
              step="0.1"
              value={form.engine_hour_reading}
              onChange={(e) => {
                setForm((p) => ({ ...p, engine_hour_reading: e.target.value }));
                setFieldErrors((p) => ({ ...p, engine_hour_reading: '' }));
              }}
              error={fieldErrors.engine_hour_reading}
              required
              disabled={submitting}
            />
            <InputField
              label="Next Service Threshold (hrs)"
              name="next_service_threshold"
              type="number"
              min="0"
              step="0.1"
              value={form.next_service_threshold}
              onChange={(e) => {
                setForm((p) => ({ ...p, next_service_threshold: e.target.value }));
                setFieldErrors((p) => ({ ...p, next_service_threshold: '' }));
              }}
              error={fieldErrors.next_service_threshold}
              required
              disabled={submitting}
            />
            <InputField
              label="Maintenance Cost (₹)"
              name="cost"
              type="number"
              min="0"
              step="0.01"
              value={form.cost}
              onChange={(e) => {
                setForm((p) => ({ ...p, cost: e.target.value }));
                setFieldErrors((p) => ({ ...p, cost: '' }));
              }}
              error={fieldErrors.cost}
              required
              disabled={submitting}
            />
            <InputField
              label="Status"
              name="status"
              as="select"
              options={STATUS_OPTIONS}
              value={form.status}
              onChange={(e) => {
                setForm((p) => ({ ...p, status: e.target.value }));
                setFieldErrors((p) => ({ ...p, status: '' }));
              }}
              error={fieldErrors.status}
              required
              disabled={submitting}
            />
            <InputField
              label="Details / Issue Description"
              name="description"
              as="textarea"
              value={form.description}
              onChange={(e) => {
                setForm((p) => ({ ...p, description: e.target.value }));
                setFieldErrors((p) => ({ ...p, description: '' }));
              }}
              error={fieldErrors.description}
              required
              fullWidth
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>

      {/* Equipment Service History Modal */}
      <Modal
        isOpen={Boolean(historyEquipment)}
        title={`Service History — ${historyEquipment}`}
        size="lg"
        onClose={() => setHistoryEquipment(null)}
        footer={
          <Button variant="outline" onClick={() => setHistoryEquipment(null)}>
            Close
          </Button>
        }
      >
        <DataTable
          columns={historyColumns}
          rows={historyRows}
          loading={historyLoading}
          error={historyError || null}
          emptyIcon={History}
          emptyTitle="No service history"
          emptyDescription="Past servicing records for this machine will appear here."
        />
      </Modal>

      {/* Use Spare Part Modal */}
      <Modal
        isOpen={Boolean(partModalRow)}
        title="Record Spare Part Used"
        subtitle={
          partModalRow ? `${formatEquipment(partModalRow)} — #${getId(partModalRow)}` : undefined
        }
        onClose={() => !usingPart && setPartModalRow(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setPartModalRow(null)} disabled={usingPart}>
              Cancel
            </Button>
            <Button type="submit" form="use-part-form" variant="primary" disabled={usingPart}>
              {usingPart ? 'Recording...' : 'Record Part Usage'}
            </Button>
          </>
        }
      >
        <form id="use-part-form" onSubmit={handleUsePartSubmit} noValidate>
          {partError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={partError} onClose={() => setPartError('')} />
            </div>
          )}
          {partsList.length === 0 && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message="No spare parts found in inventory. Add spare parts in the Spare Parts tab first." />
              <div style={{ marginTop: 8 }}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPartModalRow(null);
                    setActiveTab('spare-parts');
                  }}
                >
                  Go to Spare Parts Tab
                </Button>
              </div>
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Spare Part"
              name="spare_part_id"
              as="select"
              placeholder="Select spare part"
              options={partsList.map((p) => ({
                value: String(getId(p)),
                label: `${p.name} (Stock: ${p.quantity} ${p.unit || 'pcs'})`,
              }))}
              value={partForm.spare_part_id}
              onChange={(e) => {
                setPartForm((p) => ({ ...p, spare_part_id: e.target.value }));
                setPartErrors((p) => ({ ...p, spare_part_id: '' }));
              }}
              error={partErrors.spare_part_id}
              required
              disabled={usingPart}
            />
            <InputField
              label="Quantity Used"
              name="quantity_used"
              type="number"
              min="0.01"
              step="0.01"
              value={partForm.quantity_used}
              onChange={(e) => {
                setPartForm((p) => ({ ...p, quantity_used: e.target.value }));
                setPartErrors((p) => ({ ...p, quantity_used: '' }));
              }}
              error={partErrors.quantity_used}
              required
              disabled={usingPart}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
