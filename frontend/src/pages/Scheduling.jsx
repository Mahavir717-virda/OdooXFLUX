import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  ClipboardList,
  RefreshCw,
  Timer,
  Tractor,
  UserCheck,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DashboardCard from '../components/DashboardCard';
import DataTable from '../components/DataTable';
import ViewToggle from '../components/ViewToggle';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import RainfallPanel from '../components/RainfallPanel';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { formatLabel } from '../config/bookingOptions';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import {
  bookingsApi,
  schedulingApi,
  villagesApi,
} from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
}

function toLocalDateTimeInput(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function formatDateTimeIST(value) {
  if (!value) return '—';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function simpleEquipmentName(row) {
  const type = row?.equipment_type || row?.type;
  if (type) return formatLabel(type);
  return row?.equipment_name || row?.name || '—';
}

export default function Scheduling() {
  const { role } = useAuth();
  const canApprovePriority = role === ROLES.ADMIN || role === ROLES.MANAGER;

  const [selectedDate, setSelectedDate] = useState('');
  const [conflictsView, setConflictsView] = useState('table');
  const [schedule, setSchedule] = useState([]);
  const [assignEquipmentOptions, setAssignEquipmentOptions] = useState([]);
  const [assignEquipmentLoading, setAssignEquipmentLoading] = useState(false);
  const [pendingBookings, setPendingBookings] = useState([]);
  const [operators, setOperators] = useState([]);
  const [operatorPool, setOperatorPool] = useState(null);
  const [fleetSummary, setFleetSummary] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [summaryError, setSummaryError] = useState('');
  const [villages, setVillages] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const inFlightRef = useRef(false);
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  // Assignment modal state
  const [assigningBooking, setAssigningBooking] = useState(null);
  const [assignForm, setAssignForm] = useState({
    equipment_id: '',
    operator_id: '',
    start_time: '',
    end_time: '',
    travel_from_village_id: '',
    travel_time_minutes: '',
  });
  const [assignErrors, setAssignErrors] = useState({});
  const [assignError, setAssignError] = useState('');
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Priority approval modal state
  const [priorityBooking, setPriorityBooking] = useState(null);
  const [priorityApproved, setPriorityApproved] = useState(false);
  const [priorityReason, setPriorityReason] = useState('');
  const [priorityError, setPriorityError] = useState('');
  const [prioritySaving, setPrioritySaving] = useState(false);

  const loadAll = useCallback(async (dateValue, { silent = false } = {}) => {
    if (silent && inFlightRef.current) return;
    const seq = ++requestSeqRef.current;
    inFlightRef.current = true;
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError('');
    }
    const dateParams = dateValue ? { date: dateValue } : undefined;
    try {
      const [schedRes, pendingRes, opRes, summaryRes, villageRes] =
        await Promise.all([
          schedulingApi.getSchedule(dateParams),
          bookingsApi.listPending(),
          schedulingApi.getAvailableOperators(dateParams),
          schedulingApi.getSummary(dateParams).catch((err) => {
            if (mountedRef.current && seq === requestSeqRef.current) {
              setSummaryError(
                err?.message || 'Failed to refresh live availability statistics. Showing last loaded values.'
              );
            }
            return null;
          }),
          villagesApi.list(),
        ]);
      if (!mountedRef.current || seq !== requestSeqRef.current) return;
      setSchedule(schedRes);
      setPendingBookings(pendingRes);
      setOperators(opRes);
      setVillages(villageRes);
      if (summaryRes) {
        setFleetSummary(Array.isArray(summaryRes.fleet) ? summaryRes.fleet : []);
        setOperatorPool(summaryRes.operators || null);
        setLastUpdated(summaryRes.updated_at ? new Date(summaryRes.updated_at) : new Date());
        setSummaryError('');
      }
      setError('');
    } catch (err) {
      if (!mountedRef.current || seq !== requestSeqRef.current) return;
      setError(err?.message || 'Failed to load scheduling data.');
    } finally {
      if (seq === requestSeqRef.current) {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAll(selectedDate);
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedDate, loadAll]);

  // Automatic polling every 30 seconds while page is visible & mounted
  useEffect(() => {
    const intervalId = setInterval(() => {
      if (document.hidden) return;
      loadAll(selectedDate, { silent: true });
    }, 30_000);
    return () => clearInterval(intervalId);
  }, [selectedDate, loadAll]);

  const openAssignModal = (booking) => {
    const now = new Date();
    const minStart = new Date(now.getTime() + 5 * 60_000);
    let startTime = toLocalDateTimeInput(minStart);
    if (booking.requested_date) {
      const candidate = new Date(`${String(booking.requested_date).slice(0, 10)}T08:00`);
      if (!Number.isNaN(candidate.getTime()) && candidate.getTime() > now.getTime()) {
        startTime = toLocalDateTimeInput(candidate);
      }
    }
    const endDate = new Date(new Date(startTime).getTime() + 4 * 60 * 60_000);
    const endTime = toLocalDateTimeInput(endDate);

    setAssigningBooking(booking);
    setAssignForm({
      equipment_id: '',
      operator_id: '',
      start_time: startTime,
      end_time: endTime,
      travel_from_village_id: '',
      travel_time_minutes: '',
    });
    setAssignEquipmentOptions([]);
    setAssignErrors({});
    setAssignError('');
    schedulingApi
      .getAvailableOperators({ start_time: startTime, end_time: endTime })
      .then((list) => setOperators(list))
      .catch(() => {});
  };

  // Auto-fetch matching-type & available equipment whenever booking, date, start time, or end time changes
  useEffect(() => {
    if (!assigningBooking) return;
    let active = true;
    const eqType = assigningBooking.equipment_type;
    const hasValidWindow =
      Boolean(assignForm.start_time && assignForm.end_time) &&
      new Date(assignForm.end_time) > new Date(assignForm.start_time);

    if (!eqType || !hasValidWindow) {
      const clearTimer = setTimeout(() => {
        if (!active) return;
        setAssignEquipmentOptions([]);
        setAssignEquipmentLoading(false);
        setAssignForm((prev) => (prev.equipment_id ? { ...prev, equipment_id: '' } : prev));
      }, 0);
      return () => {
        active = false;
        clearTimeout(clearTimer);
      };
    }

    const fetchTimer = setTimeout(() => {
      if (!active) return;
      setAssignEquipmentLoading(true);
      schedulingApi
        .getAvailability({
          date: selectedDate || undefined,
          start_time: assignForm.start_time,
          end_time: assignForm.end_time,
          equipment_type: eqType,
        })
        .then((list) => {
          if (!active) return;
          // Keep only machines matching the booking's exact equipment_type
          const matching = list.filter((e) => e.equipment_type === eqType);
          setAssignEquipmentOptions(matching);
          setAssignForm((prev) => {
            const stillValid = matching.some((e) => String(getId(e)) === prev.equipment_id);
            return {
              ...prev,
              equipment_id: stillValid
                ? prev.equipment_id
                : matching[0]
                ? String(getId(matching[0]))
                : '',
            };
          });
        })
        .catch(() => {
          if (!active) return;
          setAssignEquipmentOptions([]);
          setAssignForm((prev) => (prev.equipment_id ? { ...prev, equipment_id: '' } : prev));
        })
        .finally(() => {
          if (active) setAssignEquipmentLoading(false);
        });
    }, 0);

    return () => {
      active = false;
      clearTimeout(fetchTimer);
    };
  }, [assigningBooking, selectedDate, assignForm.start_time, assignForm.end_time]);

  const noOperatorsAvailable =
    !loading &&
    operators.length === 0;

  const validateAssign = () => {
    const errors = {};
    if (!assignForm.equipment_id) errors.equipment_id = 'No matching available equipment for this slot.';
    if (noOperatorsAvailable) {
      errors.operator_id =
        'No operators are currently available. Wait until an operator completes or cancels a job.';
    }
    if (!assignForm.start_time) {
      errors.start_time = 'Select start time.';
    } else if (new Date(assignForm.start_time).getTime() < Date.now() - 60_000) {
      errors.start_time = 'Start time cannot be in the past.';
    }
    if (!assignForm.end_time) {
      errors.end_time = 'Select end time.';
    } else if (
      assignForm.start_time &&
      new Date(assignForm.end_time) <= new Date(assignForm.start_time)
    ) {
      errors.end_time = 'End time must be after start time.';
    }
    setAssignErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assigningBooking || !validateAssign()) return;

    setAssignSubmitting(true);
    setAssignError('');
    setSuccess('');

    try {
      await schedulingApi.assign(getId(assigningBooking), {
        equipment_id: assignForm.equipment_id,
        operator_id: assignForm.operator_id || undefined,
        start_time: assignForm.start_time,
        end_time: assignForm.end_time,
        travel_from_village_id: assignForm.travel_from_village_id || undefined,
        travel_time_minutes:
          assignForm.travel_time_minutes === ''
            ? undefined
            : Number(assignForm.travel_time_minutes),
      });
      setSuccess('Booking scheduled and assigned successfully.');
      setAssigningBooking(null);
      await loadAll(selectedDate);
    } catch (err) {
      // Backend is the source of truth for availability & conflict validation
      setAssignError(
        err?.message ||
          'Assignment was rejected due to a scheduling conflict. Availability has been refreshed.'
      );
      // Automatically refresh backend availability, schedule, and conflicts
      await loadAll(selectedDate);
    } finally {
      setAssignSubmitting(false);
    }
  };

  const openPriorityModal = (booking) => {
    setPriorityBooking(booking);
    setPriorityApproved(Boolean(booking.priority_approved));
    setPriorityReason(booking.priority_reason || '');
    setPriorityError('');
  };

  const handlePrioritySubmit = async (e) => {
    e.preventDefault();
    if (!priorityBooking) return;
    if (priorityApproved && !priorityReason.trim()) {
      setPriorityError('Provide a reason when approving priority.');
      return;
    }
    setPrioritySaving(true);
    setPriorityError('');
    setSuccess('');
    try {
      await bookingsApi.setPriority(getId(priorityBooking), {
        priority_approved: priorityApproved,
        priority_reason: priorityReason.trim(),
      });
      setSuccess('Booking priority status updated.');
      setPriorityBooking(null);
      await loadAll(selectedDate);
    } catch (err) {
      setPriorityError(err?.message || 'Failed to update priority status.');
    } finally {
      setPrioritySaving(false);
    }
  };

  const scheduleColumns = [
    {
      key: 'queue_order',
      label: 'Order',
      render: (row, idx) =>
        row.queue_position ?? row.booking_order ? `#${row.queue_position ?? row.booking_order}` : `#${(idx ?? 0) + 1}`,
    },
    {
      key: 'equipment',
      label: 'Equipment',
      render: (row) => simpleEquipmentName(row),
    },
    {
      key: 'operator',
      label: 'Operator',
      render: (row) => row.operator_name || row.operator?.name || 'Auto-assigned',
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'village',
      label: 'Village',
      render: (row) => row.village_name || row.village?.name || '—',
    },
    {
      key: 'start_time',
      label: 'Start Time',
      render: (row) => formatDateTimeIST(row.start_time),
    },
    {
      key: 'end_time',
      label: 'End Time',
      render: (row) => formatDateTimeIST(row.end_time),
    },
    {
      key: 'travel_time',
      label: 'Travel Time',
      render: (row) => {
        const mins = row.travel_time_minutes ?? row.travel_time;
        return mins !== undefined && mins !== null && mins !== '' ? `${mins} min` : '—';
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Scheduled'} />,
    },
  ];

  const availabilityColumns = [
    {
      key: 'label',
      label: 'Equipment',
      render: (row) =>
        row.label ||
        (row.equipment_type === 'tractor'
          ? 'Tractor + Rotavator'
          : formatLabel(row.equipment_type)),
    },
    {
      key: 'available',
      label: 'Available',
      render: (row) => {
        const count = Number(row.available ?? 0);
        return (
          <StatusBadge
            status={`${count} available`}
            variant={count > 0 ? 'success' : 'danger'}
          />
        );
      },
    },
    {
      key: 'busy',
      label: 'Busy',
      render: (row) => Number(row.busy ?? 0),
    },
    {
      key: 'maintenance',
      label: 'Maintenance',
      render: (row) => Number(row.maintenance ?? 0),
    },
    {
      key: 'total',
      label: 'Total',
      render: (row) => Number(row.total ?? 0),
    },
  ];

  const pendingColumns = [
    {
      key: 'order',
      label: 'Queue #',
      render: (row, idx) =>
        row.queue_position ?? row.booking_order ? `#${row.queue_position ?? row.booking_order}` : `#${(idx ?? 0) + 1}`,
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'village',
      label: 'Village',
      render: (row) => row.village_name || row.village?.name || '—',
    },
    {
      key: 'equipment_type',
      label: 'Requested Type',
      render: (row) => formatLabel(row.equipment_type || row.equipmentType),
    },
    {
      key: 'area_acres',
      label: 'Area (Acres)',
      render: (row) => (row.area_acres != null ? `${row.area_acres} ac` : '—'),
    },
    {
      key: 'priority',
      label: 'Priority / Group Rate',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {row.priority_approved ? (
            <>
              <StatusBadge status="Priority Approved" variant="warning" />
              {row.priority_reason && (
                <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                  {row.priority_reason}
                </span>
              )}
            </>
          ) : (
            <span>Standard</span>
          )}
          {(row.approved_group_rate || row.group_rate) && (
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Group rate: ₹{row.approved_group_rate ?? row.group_rate}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'requested_date',
      label: 'Requested Date',
      render: (row) =>
        row.requested_date ? String(row.requested_date).slice(0, 10) : '—',
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) => (
        <div className="row-actions">
          {canApprovePriority && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openPriorityModal(row)}
              >
                Priority
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={UserCheck}
                disabled={noOperatorsAvailable}
                title={
                  noOperatorsAvailable
                    ? 'Cannot schedule: no operators are currently available'
                    : 'Assign equipment and operator'
                }
                onClick={() => openAssignModal(row)}
              >
                Assign
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  // Assign modal dropdown shows unique machines as `name (code)` using equipment ID as value
  const equipmentOptions = assignEquipmentOptions.map((item) => {
    const name = item?.name || simpleEquipmentName(item);
    return {
      value: String(getId(item)),
      label: item?.code ? `${name} (${item.code})` : name,
    };
  });

  const nowMin = toLocalDateTimeInput(new Date());

  const operatorOptions = operators.map((op) => ({
    value: String(getId(op)),
    label: `${op.name} — Available`,
  }));

  return (
    <div className="page">
      <PageHeader
        title="Schedule & Fair Dispatch"
        description="View dispatch schedule, backend-verified equipment availability, fair booking order, conflicts, and rainfall."
        actions={
          <>
            <InputField
              name="scheduleDateFilter"
              type="date"
              aria-label="Filter schedule by date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
            {lastUpdated && (
              <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                Updated {lastUpdated.toLocaleTimeString('en-IN', { hour12: true })}
              </span>
            )}
            <Button
              variant="outline"
              icon={RefreshCw}
              onClick={() => loadAll(selectedDate)}
              disabled={loading || refreshing}
            >
              {loading || refreshing ? 'Refreshing...' : 'Refresh'}
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && (
        <ErrorBanner message={error} onRetry={() => loadAll(selectedDate)} />
      )}
      {summaryError && !error && (
        <ErrorBanner message={summaryError} onRetry={() => loadAll(selectedDate)} />
      )}

      {noOperatorsAvailable && !error && (
        <ErrorBanner
          message="No operators are currently available. Scheduling is paused until an operator completes or cancels an assigned job."
        />
      )}

      <div className="stats-grid">
        {fleetSummary.map((item) => (
          <DashboardCard
            key={item.equipment_type}
            title={
              item.label ||
              (item.equipment_type === 'tractor'
                ? 'Tractor + Rotavator'
                : formatLabel(item.equipment_type))
            }
            value={`${item.available} / ${item.total}`}
            helper={`${item.busy} busy · ${item.maintenance ?? 0} maint.`}
            icon={Tractor}
          />
        ))}
        <DashboardCard
          title="Operators Available"
          value={
            operatorPool
              ? `${operatorPool.available_operators} / ${operatorPool.total_operators}`
              : loading
              ? '...'
              : '—'
          }
          helper={
            operatorPool
              ? `${operatorPool.busy_operators} currently assigned`
              : loading
              ? 'Loading availability...'
              : 'Unavailable'
          }
          icon={Timer}
        />
      </div>

      {/* Main Dispatch Schedule */}
      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Assigned Schedule</h3>
            <p className="card-subtitle">
              Equipment, operator, timing, travel time, and transparent queue order
            </p>
          </div>
        </div>
        <DataTable
          columns={scheduleColumns}
          rows={schedule}
          loading={loading}
          emptyIcon={CalendarDays}
          emptyTitle="No scheduled jobs"
          emptyDescription="Scheduled equipment assignments will appear here from the backend API."
        />
      </section>

      {/* Pending Bookings (Fair Queue) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Pending Bookings (Fair Scheduling Queue)</h3>
            <p className="card-subtitle">
              Order: 1) Manual Priority → 2) Nearest Requested Date → 3) Largest Area (Acres)
            </p>
          </div>
        </div>
        <DataTable
          columns={pendingColumns}
          rows={pendingBookings}
          loading={loading}
          emptyIcon={ClipboardList}
          emptyTitle="No pending bookings"
          emptyDescription="Pending requests waiting for equipment and operator assignment appear here."
        />
      </section>

      {/* Availability & Conflicts */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Equipment Availability</h3>
              <p className="card-subtitle">Reported directly by the backend availability API</p>
            </div>
          </div>
          <DataTable
            columns={availabilityColumns}
            rows={fleetSummary}
            loading={loading}
            emptyIcon={Tractor}
            emptyTitle="No availability data"
            emptyDescription="Connect the availability API to view available and unavailable equipment."
          />
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Scheduling Conflicts</h3>
              <p className="card-subtitle">Detected by backend conflict checks</p>
            </div>
            <ViewToggle view={conflictsView} onChange={setConflictsView} />
          </div>
          <DataTable
            columns={conflictColumns}
            rows={conflicts}
            loading={loading}
            view={conflictsView}
            emptyIcon={AlertTriangle}
            emptyTitle="No conflicts reported"
            emptyDescription="Any overlapping assignments returned by the backend will appear here."
          />
        </section>
      </div>

      {/* Rainfall Section */}
      <RainfallPanel villages={villages} />

      {/* Assignment Modal */}
      <Modal
        isOpen={Boolean(assigningBooking)}
        title="Assign Equipment & Operator"
        subtitle={
          assigningBooking
            ? `Farmer: ${assigningBooking.farmer_name || assigningBooking.farmer?.name || '—'} · ${assigningBooking.village_name || assigningBooking.village?.name || '—'}`
            : undefined
        }
        onClose={() => !assignSubmitting && setAssigningBooking(null)}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setAssigningBooking(null)}
              disabled={assignSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="assign-form"
              variant="primary"
              disabled={assignSubmitting || noOperatorsAvailable}
            >
              {assignSubmitting ? 'Assigning...' : 'Confirm Assignment'}
            </Button>
          </>
        }
      >
        <form id="assign-form" onSubmit={handleAssignSubmit} noValidate>
          {noOperatorsAvailable && !assignError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message="No operators are currently available. You cannot schedule this booking until an operator becomes free." />
            </div>
          )}
          {assignError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner
                message={assignError}
                onClose={() => setAssignError('')}
              />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Farmer"
              name="assign_farmer_name"
              value={assigningBooking?.farmer_name || assigningBooking?.farmer?.name || '—'}
              readOnly
              disabled
            />
            <InputField
              label="Village"
              name="assign_village_name"
              value={assigningBooking?.village_name || assigningBooking?.village?.name || '—'}
              readOnly
              disabled
            />
            <InputField
              label="Equipment (Auto-selected)"
              name="equipment_id"
              as="select"
              placeholder={
                assignEquipmentLoading
                  ? 'Checking available machines...'
                  : 'Select equipment'
              }
              options={equipmentOptions}
              value={assignForm.equipment_id}
              onChange={(e) => {
                setAssignForm((p) => ({ ...p, equipment_id: e.target.value }));
                setAssignErrors((p) => ({ ...p, equipment_id: '' }));
              }}
              error={assignErrors.equipment_id}
              helperText={
                assignEquipmentLoading
                  ? `Checking available ${formatLabel(assigningBooking?.equipment_type)} for this time slot...`
                  : assignEquipmentOptions.length === 0
                  ? `0 ${formatLabel(assigningBooking?.equipment_type)} available for this time slot.`
                  : `${assignEquipmentOptions.length} ${formatLabel(assigningBooking?.equipment_type)} available for this time slot (auto-selected).`
              }
              required
              disabled={assignSubmitting || assignEquipmentLoading}
            />
            <InputField
              label="Operator (Auto-assigned if blank)"
              name="operator_id"
              as="select"
              placeholder={
                operators.length === 0
                  ? 'No free operators available'
                  : 'Auto-assign free operator'
              }
              options={operatorOptions}
              value={assignForm.operator_id}
              onChange={(e) => {
                setAssignForm((p) => ({ ...p, operator_id: e.target.value }));
                setAssignErrors((p) => ({ ...p, operator_id: '' }));
              }}
              error={assignErrors.operator_id}
              helperText={
                operatorPool
                  ? `${operatorPool.available_operators} of ${operatorPool.total_operators} operators currently available.`
                  : 'Loading operator availability...'
              }
              disabled={assignSubmitting}
            />
            <InputField
              label="Start Time"
              name="start_time"
              type="datetime-local"
              min={nowMin}
              value={assignForm.start_time}
              onChange={(e) => {
                setAssignForm((p) => ({ ...p, start_time: e.target.value }));
                setAssignErrors((p) => ({ ...p, start_time: '' }));
              }}
              error={assignErrors.start_time}
              required
              disabled={assignSubmitting}
            />
            <InputField
              label="End Time"
              name="end_time"
              type="datetime-local"
              min={assignForm.start_time || nowMin}
              value={assignForm.end_time}
              onChange={(e) => {
                setAssignForm((p) => ({ ...p, end_time: e.target.value }));
                setAssignErrors((p) => ({ ...p, end_time: '' }));
              }}
              error={assignErrors.end_time}
              required
              disabled={assignSubmitting}
            />
            <InputField
              label="Travel From Village (Optional)"
              name="travel_from_village_id"
              as="select"
              placeholder="Same village / no travel lookup"
              options={villages.map((v) => ({
                value: String(getId(v)),
                label: v.district ? `${v.name} (${v.district})` : v.name,
              }))}
              value={assignForm.travel_from_village_id}
              onChange={(e) =>
                setAssignForm((p) => ({ ...p, travel_from_village_id: e.target.value }))
              }
              helperText="Backend calculates travel minutes when a village route is configured."
              fullWidth
              disabled={assignSubmitting}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(priorityBooking)}
        title="Priority Approval"
        subtitle={
          priorityBooking
            ? `Booking #${getId(priorityBooking)} · ${priorityBooking.farmer_name || 'Farmer'}`
            : undefined
        }
        onClose={() => !prioritySaving && setPriorityBooking(null)}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setPriorityBooking(null)}
              disabled={prioritySaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="priority-form"
              variant="primary"
              disabled={prioritySaving}
            >
              {prioritySaving ? 'Saving...' : 'Save Priority'}
            </Button>
          </>
        }
      >
        <form id="priority-form" onSubmit={handlePrioritySubmit} noValidate>
          {priorityError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={priorityError} onClose={() => setPriorityError('')} />
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={priorityApproved}
                onChange={(e) => setPriorityApproved(e.target.checked)}
                disabled={prioritySaving}
              />
              <span>Approve priority flag (queue remains chronologically visible)</span>
            </label>
            <InputField
              label="Priority Reason"
              name="priorityReason"
              as="textarea"
              value={priorityReason}
              onChange={(e) => setPriorityReason(e.target.value)}
              placeholder="Required when approving priority (e.g. crop ripening emergency)"
              disabled={prioritySaving}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
