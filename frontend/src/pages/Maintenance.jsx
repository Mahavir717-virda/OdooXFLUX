import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  History,
  Plus,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import DashboardCard from '../components/DashboardCard';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import SparePartsPanel from '../components/SparePartsPanel';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { equipmentApi, maintenanceApi } from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
}

const SERVICE_TYPES = ['Preventive', 'Repair', 'Inspection', 'Oil Change'];
const STATUS_OPTIONS = ['Pending', 'In Progress', 'Completed'];

const EMPTY_FORM = {
  equipment_id: '',
  service_type: 'Preventive',
  engine_hour_reading: '',
  next_service_threshold: '',
  cost: '',
  service_date: '',
  status: 'Pending',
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

  // Add / Breakdown modal
  const [modalMode, setModalMode] = useState(null); // 'maintenance' | 'breakdown' | null
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Service history modal
  const [historyEquipment, setHistoryEquipment] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recList, eqList, alertData] = await Promise.all([
        maintenanceApi.list(),
        equipmentApi.list().catch(() => []),
        maintenanceApi.getAlerts().catch(() => ({})),
      ]);
      setRecords(recList);
      setEquipmentList(eqList);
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
      equipmentApi.list().catch(() => []),
      maintenanceApi.getAlerts().catch(() => ({})),
    ])
      .then(([recList, eqList, alertData]) => {
        if (!active) return;
        setRecords(recList);
        setEquipmentList(eqList);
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

  const openModal = (mode) => {
    setModalMode(mode);
    setForm({
      ...EMPTY_FORM,
      service_type: mode === 'breakdown' ? 'Breakdown' : 'Preventive',
      service_date: new Date().toISOString().slice(0, 10),
    });
    setFieldErrors({});
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.equipment_id) errors.equipment_id = 'Select equipment.';
    if (form.engine_hour_reading !== '' && Number(form.engine_hour_reading) < 0) {
      errors.engine_hour_reading = 'Cannot be negative.';
    }
    if (form.cost !== '' && Number(form.cost) < 0) {
      errors.cost = 'Cost cannot be negative.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');

    const payload = {
      equipment_id: form.equipment_id,
      service_type: modalMode === 'breakdown' ? 'Breakdown' : form.service_type,
      engine_hour_reading:
        form.engine_hour_reading === '' ? undefined : Number(form.engine_hour_reading),
      next_service_threshold:
        form.next_service_threshold === ''
          ? undefined
          : Number(form.next_service_threshold),
      cost: form.cost === '' ? undefined : Number(form.cost),
      service_date: form.service_date || undefined,
      status: form.status,
      description: form.description.trim() || undefined,
    };

    try {
      if (modalMode === 'breakdown') {
        await maintenanceApi.reportBreakdown(payload);
        setSuccess('Breakdown reported successfully.');
      } else {
        await maintenanceApi.create(payload);
        setSuccess('Maintenance record added.');
      }
      setModalMode(null);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to save record.');
    } finally {
      setSubmitting(false);
    }
  };

  const openHistory = async (row) => {
    const eqId = row.equipment_id ?? row.equipment?.id;
    setHistoryEquipment(row.equipment_name || row.equipment?.name || `Equipment #${eqId}`);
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

  const columns = [
    {
      key: 'equipment',
      label: 'Equipment',
      render: (row) => row.equipment_name || row.equipment?.name || '—',
    },
    { key: 'service_type', label: 'Service Type' },
    {
      key: 'engine_hour_reading',
      label: 'Engine Hours',
      render: (row) =>
        row.engine_hour_reading !== undefined ? `${row.engine_hour_reading} hrs` : '—',
    },
    {
      key: 'next_service_threshold',
      label: 'Next Service',
      render: (row) =>
        row.next_service_threshold !== undefined
          ? `${row.next_service_threshold} hrs`
          : '—',
    },
    {
      key: 'cost',
      label: 'Cost',
      render: (row) => (row.cost !== undefined ? `₹${row.cost}` : '—'),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Pending'} />,
    },
    {
      key: 'actions',
      label: 'History',
      render: (row) => (
        <Button variant="outline" size="sm" icon={History} onClick={() => openHistory(row)}>
          History
        </Button>
      ),
    },
  ];

  const affectedColumns = [
    {
      key: 'booking',
      label: 'Booking',
      render: (row) => row.booking_code || `#${getId(row)}`,
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'equipment',
      label: 'Equipment',
      render: (row) => row.equipment_name || row.equipment?.name || '—',
    },
    {
      key: 'requested_date',
      label: 'Requested Date',
      render: (row) =>
        row.requested_date ? String(row.requested_date).slice(0, 10) : '—',
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Waiting'} variant="warning" />,
    },
  ];

  const equipmentOptions = equipmentList.map((eq) => ({
    value: String(getId(eq)),
    label: eq.code ? `${eq.name} (${eq.code})` : eq.name,
  }));

  return (
    <div className="page">
      <PageHeader
        title="Maintenance & Spare Parts"
        description="Track servicing, breakdowns, affected bookings, upcoming services, and spare parts stock."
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

      <div className="stats-grid">
        <DashboardCard
          title="Under Maintenance"
          value={alerts.under_maintenance.length}
          helper="Machines unavailable"
          icon={Wrench}
        />
        <DashboardCard
          title="Upcoming Services"
          value={alerts.upcoming_services.length}
          helper="Approaching hour threshold"
          icon={History}
        />
        <DashboardCard
          title="Breakdown Alerts"
          value={alerts.breakdowns.length}
          helper="Open breakdown tickets"
          icon={AlertTriangle}
        />
        <DashboardCard
          title="Affected Bookings"
          value={alerts.affected_bookings.length}
          helper="Waiting due to breakdown"
          icon={AlertTriangle}
        />
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'maintenance' ? 'active' : ''}`}
          onClick={() => setActiveTab('maintenance')}
        >
          Maintenance & Breakdowns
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
          <section className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Maintenance & Breakdown Records</h3>
                <p className="card-subtitle">Engine hours, thresholds, costs, and status</p>
              </div>
            </div>
            <DataTable
              columns={columns}
              rows={records}
              loading={loading}
              emptyIcon={Wrench}
              emptyTitle="No maintenance records"
              emptyDescription="Add preventive maintenance or report a breakdown to begin tracking."
            />
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Waiting Bookings Affected by Breakdown</h3>
                <p className="card-subtitle">Reported by the backend maintenance alerts API</p>
              </div>
            </div>
            <DataTable
              columns={affectedColumns}
              rows={alerts.affected_bookings}
              loading={loading}
              emptyIcon={AlertTriangle}
              emptyTitle="No affected bookings"
              emptyDescription="No bookings are currently reported as impacted by equipment breakdowns."
            />
          </section>
        </>
      ) : (
        <SparePartsPanel />
      )}

      {/* Add Maintenance / Breakdown Modal */}
      <Modal
        isOpen={Boolean(modalMode)}
        title={modalMode === 'breakdown' ? 'Report Equipment Breakdown' : 'Add Maintenance Record'}
        subtitle="Fields marked with * are required."
        onClose={() => !submitting && setModalMode(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalMode(null)} disabled={submitting}>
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
              onChange={(e) => setForm((p) => ({ ...p, equipment_id: e.target.value }))}
              error={fieldErrors.equipment_id}
              required
              disabled={submitting}
            />
            {modalMode !== 'breakdown' && (
              <InputField
                label="Service Type"
                name="service_type"
                as="select"
                options={SERVICE_TYPES}
                value={form.service_type}
                onChange={(e) => setForm((p) => ({ ...p, service_type: e.target.value }))}
                disabled={submitting}
              />
            )}
            <InputField
              label="Engine-Hour Reading"
              name="engine_hour_reading"
              type="number"
              min="0"
              step="0.1"
              value={form.engine_hour_reading}
              onChange={(e) =>
                setForm((p) => ({ ...p, engine_hour_reading: e.target.value }))
              }
              error={fieldErrors.engine_hour_reading}
              disabled={submitting}
            />
            <InputField
              label="Next Service Threshold (hrs)"
              name="next_service_threshold"
              type="number"
              min="0"
              step="0.1"
              value={form.next_service_threshold}
              onChange={(e) =>
                setForm((p) => ({ ...p, next_service_threshold: e.target.value }))
              }
              disabled={submitting}
            />
            <InputField
              label="Maintenance Cost (₹)"
              name="cost"
              type="number"
              min="0"
              step="0.01"
              value={form.cost}
              onChange={(e) => setForm((p) => ({ ...p, cost: e.target.value }))}
              error={fieldErrors.cost}
              disabled={submitting}
            />
            <InputField
              label="Status"
              name="status"
              as="select"
              options={STATUS_OPTIONS}
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              disabled={submitting}
            />
            <InputField
              label="Details / Issue Description"
              name="description"
              as="textarea"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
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
          columns={columns.filter((c) => c.key !== 'actions')}
          rows={historyRows}
          loading={historyLoading}
          error={historyError || null}
          emptyIcon={History}
          emptyTitle="No service history"
          emptyDescription="Past servicing records for this machine will appear here."
        />
      </Modal>
    </div>
  );
}
