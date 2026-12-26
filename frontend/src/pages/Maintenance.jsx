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
import ViewToggle from '../components/ViewToggle';
import DashboardCard from '../components/DashboardCard';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import SparePartsPanel from '../components/SparePartsPanel';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { formatLabel } from '../config/bookingOptions';
import { equipmentApi, maintenanceApi, sparePartsApi } from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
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
  const [recordsView, setRecordsView] = useState('table');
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

  // Use spare part modal
  const [partModalRow, setPartModalRow] = useState(null);
  const [partsList, setPartsList] = useState([]);
  const [partForm, setPartForm] = useState({ spare_part_id: '', quantity_used: '1' });
  const [partError, setPartError] = useState('');
  const [usingPart, setUsingPart] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recList, eqList, alertData, spareList] = await Promise.all([
        maintenanceApi.list(),
        equipmentApi.list().catch(() => []),
        maintenanceApi.getAlerts().catch(() => ({})),
        sparePartsApi.list().catch(() => []),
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
      equipmentApi.list().catch(() => []),
      maintenanceApi.getAlerts().catch(() => ({})),
      sparePartsApi.list().catch(() => []),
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

  const openModal = (mode) => {
    setModalMode(mode);
    setForm({
      ...EMPTY_FORM,
      service_type: mode === 'breakdown' ? 'breakdown' : 'regular_service',
      service_date: new Date().toISOString().slice(0, 10),
    });
    setFieldErrors({});
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.equipment_id) errors.equipment_id = 'Select equipment.';
    if (!form.service_date) errors.service_date = 'Select maintenance date.';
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
      maintenance_type: modalMode === 'breakdown' ? 'breakdown' : form.service_type,
      service_type: modalMode === 'breakdown' ? 'breakdown' : form.service_type,
      engine_hour_reading:
        form.engine_hour_reading === '' ? undefined : Number(form.engine_hour_reading),
      next_service_threshold:
        form.next_service_threshold === ''
          ? undefined
          : Number(form.next_service_threshold),
      cost: form.cost === '' ? undefined : Number(form.cost),
      maintenance_date: form.service_date,
      service_date: form.service_date,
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

  const handleUsePartSubmit = async (e) => {
    e.preventDefault();
    if (!partForm.spare_part_id || Number(partForm.quantity_used) <= 0) {
      setPartError('Select a spare part and enter a positive quantity.');
      return;
    }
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

  const columns = [
    {
      key: 'service_date',
      label: 'Date',
      render: (row) =>
        row.service_date || row.maintenance_date
          ? String(row.service_date || row.maintenance_date).slice(0, 10)
          : '—',
    },
    {
      key: 'equipment',
      label: 'Equipment',
      render: (row) => row.equipment_name || row.equipment?.name || '—',
    },
    {
      key: 'service_type',
      label: 'Service Type',
      render: (row) => formatLabel(row.service_type || row.maintenance_type),
    },
    {
      key: 'description',
      label: 'Details',
      render: (row) => row.description || '—',
    },
    {
      key: 'engine_hour_reading',
      label: 'Engine Hours',
      render: (row) =>
        row.engine_hour_reading != null ? `${row.engine_hour_reading} hrs` : '—',
    },
    {
      key: 'next_service_threshold',
      label: 'Next Service',
      render: (row) =>
        row.next_service_threshold != null
          ? `${row.next_service_threshold} hrs`
          : '—',
    },
    {
      key: 'cost',
      label: 'Cost',
      render: (row) => (row.cost != null ? `₹${row.cost}` : '—'),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Pending'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="row-actions">
          {String(row.status || '').toLowerCase() !== 'completed' && (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                try {
                  await maintenanceApi.update(getId(row), { status: 'completed' });
                  setSuccess('Maintenance marked completed.');
                  await loadData();
                } catch (err) {
                  setError(err?.message || 'Failed to update status.');
                }
              }}
            >
              Complete
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              setPartModalRow(row);
              setPartForm({ spare_part_id: '', quantity_used: '1' });
              setPartError('');
              try {
                setPartsList(await sparePartsApi.list());
              } catch (err) {
                setPartError(err?.message || 'Failed to load spare parts.');
              }
            }}
          >
            Use Part
          </Button>
          <Button variant="outline" size="sm" icon={History} onClick={() => openHistory(row)}>
            History
          </Button>
        </div>
      ),
    },
  ];

  const upcomingColumns = [
    {
      key: 'equipment_name',
      label: 'Equipment',
      render: (row) => row.equipment_name || '—',
    },
    {
      key: 'meter_reading',
      label: 'Current Meter',
      render: (row) => (row.meter_reading != null ? `${row.meter_reading} hrs` : '—'),
    },
    {
      key: 'next_service_hours',
      label: 'Next Service At',
      render: (row) =>
        row.next_service_hours != null ? `${row.next_service_hours} hrs` : '—',
    },
    {
      key: 'hours_until_service',
      label: 'Remaining',
      render: (row) =>
        row.hours_until_service != null
          ? `${Number(row.hours_until_service).toFixed(1)} hrs`
          : '—',
    },
    {
      key: 'is_due',
      label: 'Due Status',
      render: (row) => (
        <StatusBadge
          status={row.is_due ? 'Service Due' : 'Upcoming'}
          variant={row.is_due ? 'danger' : 'warning'}
        />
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
              <ViewToggle view={recordsView} onChange={setRecordsView} />
            </div>
            <DataTable
              columns={columns}
              rows={records}
              loading={loading}
              view={recordsView}
              emptyIcon={Wrench}
              emptyTitle="No maintenance records"
              emptyDescription="Add preventive maintenance or report a breakdown to begin tracking."
            />
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Upcoming Services</h3>
                <p className="card-subtitle">Calculated from DB meter readings and service thresholds</p>
              </div>
            </div>
            <DataTable
              columns={upcomingColumns}
              rows={alerts.upcoming_services}
              loading={loading}
              emptyIcon={History}
              emptyTitle="No upcoming services"
              emptyDescription="Completed records with a next service threshold appear here."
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
              label="Maintenance Date"
              name="service_date"
              type="date"
              value={form.service_date}
              onChange={(e) => setForm((p) => ({ ...p, service_date: e.target.value }))}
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

      {/* Use Spare Part Modal */}
      <Modal
        isOpen={Boolean(partModalRow)}
        title="Record Spare Part Used"
        subtitle={partModalRow ? `${partModalRow.equipment_name || 'Equipment'} — #${getId(partModalRow)}` : undefined}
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
              onChange={(e) => setPartForm((p) => ({ ...p, spare_part_id: e.target.value }))}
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
              onChange={(e) => setPartForm((p) => ({ ...p, quantity_used: e.target.value }))}
              required
              disabled={usingPart}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
