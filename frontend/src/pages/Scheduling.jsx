import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  ClipboardList,
  Flag,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import FleetAvailabilityBoard from '../components/FleetAvailabilityBoard';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import ActionMenu from '../components/ActionMenu';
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
import '../components/Scheduling.css';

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

function formatDateLocal(value) {
  if (!value) return '—';
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-');
    const dt = new Date(Number(y), Number(m) - 1, Number(d));
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  const dt = new Date(str);
  if (Number.isNaN(dt.getTime())) return str.slice(0, 10);
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatTimeIST(value) {
  if (!value) return '—';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return dt.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatEquipmentName(item) {
  const type = item?.equipment_type || item?.type;
  return item?.equipment_name || item?.name || (type ? formatLabel(type) : '—');
}

function ScheduleStatus({ status }) {
  const key = String(status || 'assigned').toLowerCase().replace(/\s+/g, '_');
  const label = key
    .split('_')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
    .join(' ');
  return (
    <span className={`sched-status sched-status--${key}`}>
      <span className="sched-status-dot" aria-hidden="true" />
      <span>{label || 'Scheduled'}</span>
    </span>
  );
}

export default function Scheduling() {
  const { role } = useAuth();
  const canApprovePriority = role === ROLES.ADMIN || role === ROLES.MANAGER;

  const [selectedDate, setSelectedDate] = useState('');
  const [schedule, setSchedule] = useState([]);
  const [pendingBookings, setPendingBookings] = useState([]);
  const [operators, setOperators] = useState([]);
  const [assignEquipmentOptions, setAssignEquipmentOptions] = useState([]);
  const [assignEquipmentLoading, setAssignEquipmentLoading] = useState(false);
  const [assignOperatorOptions, setAssignOperatorOptions] = useState([]);
  const [assignOperatorLoading, setAssignOperatorLoading] = useState(false);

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
                err?.message ||
                  'Failed to refresh live availability statistics. Showing last loaded values.'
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
    });
    setAssignEquipmentOptions([]);
    setAssignOperatorOptions([]);
    setAssignErrors({});
    setAssignError('');
  };

  // Refresh matching equipment & available operators whenever booking, date, start time, or end time changes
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
        setAssignOperatorOptions([]);
        setAssignEquipmentLoading(false);
        setAssignOperatorLoading(false);
        setAssignForm((prev) =>
          prev.equipment_id || prev.operator_id
            ? { ...prev, equipment_id: '', operator_id: '' }
            : prev
        );
      }, 0);
      return () => {
        active = false;
        clearTimeout(clearTimer);
      };
    }

    const fetchTimer = setTimeout(() => {
      if (!active) return;
      setAssignEquipmentLoading(true);
      setAssignOperatorLoading(true);

      Promise.all([
        schedulingApi.getAvailability({
          date: selectedDate || undefined,
          start_time: assignForm.start_time,
          end_time: assignForm.end_time,
          equipment_type: eqType,
        }),
        schedulingApi.getAvailableOperators({
          date: selectedDate || undefined,
          start_time: assignForm.start_time,
          end_time: assignForm.end_time,
        }),
      ])
        .then(([eqList, opList]) => {
          if (!active) return;
          const matching = eqList.filter((e) => e.equipment_type === eqType);
          setAssignEquipmentOptions(matching);
          setAssignOperatorOptions(opList);
          setAssignForm((prev) => {
            const validEq = matching.some((e) => String(getId(e)) === prev.equipment_id);
            const validOp = opList.some((o) => String(getId(o)) === prev.operator_id);
            return {
              ...prev,
              equipment_id: validEq
                ? prev.equipment_id
                : matching[0]
                ? String(getId(matching[0]))
                : '',
              operator_id: validOp ? prev.operator_id : '',
            };
          });
        })
        .catch(() => {
          if (!active) return;
          setAssignEquipmentOptions([]);
          setAssignOperatorOptions([]);
          setAssignForm((prev) => ({ ...prev, equipment_id: '', operator_id: '' }));
        })
        .finally(() => {
          if (active) {
            setAssignEquipmentLoading(false);
            setAssignOperatorLoading(false);
          }
        });
    }, 0);

    return () => {
      active = false;
      clearTimeout(fetchTimer);
    };
  }, [assigningBooking, selectedDate, assignForm.start_time, assignForm.end_time]);

  const noOperatorsAvailable = !loading && operators.length === 0;
  const modalNoOperators =
    Boolean(assigningBooking) &&
    !assignOperatorLoading &&
    assignOperatorOptions.length === 0;

  const validateAssign = () => {
    const errors = {};
    if (!assignForm.equipment_id) {
      errors.equipment_id = 'No matching available equipment for this slot.';
    }
    if (noOperatorsAvailable || modalNoOperators) {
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
      });
      setSuccess('Booking scheduled and assigned successfully.');
      setAssigningBooking(null);
      await loadAll(selectedDate);
    } catch (err) {
      setAssignError(
        err?.message ||
          'Assignment was rejected due to a scheduling conflict. Availability has been refreshed.'
      );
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

  // Section B — Dispatch Schedule columns
  const scheduleColumns = [
    {
      key: 'time',
      label: 'Time Window',
      render: (row) => (
        <div className="sched-time-cell">
          <span className="sched-time-date">{formatDateLocal(row.start_time)}</span>
          <span className="sched-time-range">
            {formatTimeIST(row.start_time)} – {formatTimeIST(row.end_time)}
          </span>
        </div>
      ),
    },
    {
      key: 'equipment',
      label: 'Equipment',
      render: (row) => (
        <div className="sched-equip-cell">
          <span className="sched-equip-name">{formatEquipmentName(row)}</span>
          {row.equipment_code && (
            <span className="sched-equip-code">{row.equipment_code}</span>
          )}
        </div>
      ),
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'village',
      label: 'Village',
      render: (row) => (
        <div className="sched-equip-cell">
          <span>{row.village_name || row.village?.name || '—'}</span>
          {row.travel_time_minutes != null && Number(row.travel_time_minutes) > 0 && (
            <span className="sched-meta-sub">{row.travel_time_minutes} min travel</span>
          )}
        </div>
      ),
    },
    {
      key: 'operator',
      label: 'Operator',
      render: (row) => row.operator_name || row.operator?.name || 'Unassigned',
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <ScheduleStatus status={row.status} />,
    },
  ];

  // Section C — Pending Booking Queue columns (preserves backend chronological & priority order)
  const pendingColumns = [
    {
      key: 'order',
      label: 'Queue #',
      render: (row, idx) => (
        <span className="sched-queue-num">
          #{row.queue_position ?? row.booking_order ?? (idx ?? 0) + 1}
        </span>
      ),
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
      label: 'Requested Equipment',
      render: (row) => (
        <div className="sched-equip-cell">
          <span className="sched-equip-name">
            {formatLabel(row.equipment_type || row.equipmentType)}
          </span>
          {row.area_acres != null && (
            <span className="sched-meta-sub">{row.area_acres} acres</span>
          )}
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Priority / Rate',
      render: (row) => (
        <div className="sched-priority-stack">
          {row.priority_approved ? (
            <>
              <span className="sched-priority-label">
                <span className="sched-status-dot sched-status--priority" aria-hidden="true" />
                Priority Approved
              </span>
              {row.priority_reason && (
                <span className="sched-meta-sub">{row.priority_reason}</span>
              )}
            </>
          ) : (
            <span className="sched-priority-standard">Standard queue</span>
          )}
          {(row.approved_group_rate || row.group_rate) && (
            <span className="sched-meta-sub">
              Group rate: ₹{row.approved_group_rate ?? row.group_rate}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'requested_date',
      label: 'Requested Date',
      render: (row) => (
        <span className="sched-time-range">{formatDateLocal(row.requested_date)}</span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) =>
        canApprovePriority ? (
          <ActionMenu
            label="Booking actions"
            items={[
              {
                label: 'Priority',
                icon: Flag,
                onClick: () => openPriorityModal(row),
              },
              {
                label: 'Assign',
                icon: UserCheck,
                disabled: noOperatorsAvailable,
                title: noOperatorsAvailable
                  ? 'Cannot schedule: no operators are currently available'
                  : 'Assign equipment and operator',
                onClick: () => openAssignModal(row),
              },
            ]}
          />
        ) : null,
    },
  ];

  // Section D — Unique equipment & operator dropdown options (always ID values, never names)
  const equipmentOptions = assignEquipmentOptions.map((item) => {
    const name = item?.name || formatEquipmentName(item);
    return {
      value: String(getId(item)),
      label: item?.code ? `${name} (${item.code})` : name,
    };
  });

  const operatorOptions = assignOperatorOptions.map((op) => ({
    value: String(getId(op)),
    label: op.name,
  }));

  const nowMin = toLocalDateTimeInput(new Date());

  return (
    <div className="sched-page">
      <PageHeader
        title="Schedule & Fair Dispatch"
        description="Live fleet availability, dispatch timeline, fair booking queue, and village rainfall."
        actions={
          <div className="sched-toolbar">
            <div className="sched-date-wrap">
              <InputField
                name="scheduleDateFilter"
                type="date"
                aria-label="Filter schedule by date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
            {selectedDate && (
              <Button variant="ghost" size="sm" onClick={() => setSelectedDate('')}>
                All Dates
              </Button>
            )}
            {lastUpdated && (
              <span className="sched-updated">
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
          </div>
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
        <ErrorBanner message="No operators are currently available. Scheduling is paused until an operator completes or cancels an assigned job." />
      )}

      {/* Section A — Fleet Availability Board (Equipment + Operators) */}
      <FleetAvailabilityBoard
        fleetSummary={fleetSummary}
        operatorPool={operatorPool}
      />

      {/* Section B — Dispatch Schedule */}
      <section className="sched-panel" aria-label="Dispatch Schedule">
        <div className="sched-panel-head">
          <div>
            <h3 className="sched-panel-title">Dispatch Schedule</h3>
            <p className="sched-panel-subtitle">
              {selectedDate
                ? `Assignments scheduled for ${formatDateLocal(selectedDate)}`
                : 'Active and scheduled machine assignments across all dates'}
            </p>
          </div>
          <span className="sched-panel-count">
            {schedule.length} {schedule.length === 1 ? 'assignment' : 'assignments'}
          </span>
        </div>
        <div className="sched-table-scroll">
          <DataTable
            columns={scheduleColumns}
            rows={schedule}
            loading={loading}
            emptyIcon={CalendarDays}
            emptyTitle="No scheduled jobs"
            emptyDescription={
              selectedDate
                ? 'No assignments are scheduled for the selected date.'
                : 'Assigned equipment jobs will appear here once dispatched.'
            }
          />
        </div>
      </section>

      {/* Section C — Pending Booking Queue */}
      <section className="sched-panel" aria-label="Pending Booking Queue">
        <div className="sched-panel-head">
          <div>
            <h3 className="sched-panel-title">Pending Booking Queue</h3>
            <p className="sched-panel-subtitle">
              Ordered by manual priority, nearest requested date, and field area
            </p>
          </div>
          <span className="sched-panel-count">
            {pendingBookings.length} pending
          </span>
        </div>
        <div className="sched-table-scroll">
          <DataTable
            columns={pendingColumns}
            rows={pendingBookings}
            loading={loading}
            emptyIcon={ClipboardList}
            emptyTitle="No pending bookings"
            emptyDescription="Bookings waiting for machine and operator assignment appear here."
          />
        </div>
      </section>

      {/* Village Rainfall Panel (existing shared component) */}
      <div className="sched-rainfall-wrap">
        <RainfallPanel villages={villages} />
      </div>

      {/* Section D — Equipment Assignment Modal */}
      <Modal
        isOpen={Boolean(assigningBooking)}
        title="Assign Equipment & Operator"
        subtitle="Select an available machine and operator for this booking window."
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
              disabled={assignSubmitting || noOperatorsAvailable || modalNoOperators}
            >
              {assignSubmitting ? 'Assigning...' : 'Confirm Assignment'}
            </Button>
          </>
        }
      >
        <form id="assign-form" onSubmit={handleAssignSubmit} noValidate>
          {assigningBooking && (
            <div className="sched-modal-context">
              <div className="sched-modal-meta">
                <span className="sched-modal-meta-label">Farmer</span>
                <span className="sched-modal-meta-value">
                  {assigningBooking.farmer_name || assigningBooking.farmer?.name || '—'}
                </span>
              </div>
              <div className="sched-modal-meta">
                <span className="sched-modal-meta-label">Village</span>
                <span className="sched-modal-meta-value">
                  {assigningBooking.village_name || assigningBooking.village?.name || '—'}
                </span>
              </div>
              <div className="sched-modal-meta">
                <span className="sched-modal-meta-label">Requested Type</span>
                <span className="sched-modal-meta-value">
                  {formatLabel(assigningBooking.equipment_type)}
                </span>
              </div>
            </div>
          )}

          {(noOperatorsAvailable || modalNoOperators) && !assignError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message="No operators are currently available for this time window. Scheduling is blocked until an operator completes or cancels a job." />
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
              label="Equipment"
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
                  ? `Checking available ${formatLabel(assigningBooking?.equipment_type)}...`
                  : assignEquipmentOptions.length === 0
                  ? `0 ${formatLabel(assigningBooking?.equipment_type)} available for this window.`
                  : `${assignEquipmentOptions.length} ${formatLabel(assigningBooking?.equipment_type)} available (unique code shown).`
              }
              required
              disabled={assignSubmitting || assignEquipmentLoading}
            />
            <InputField
              label="Operator (Auto-assigned if blank)"
              name="operator_id"
              as="select"
              placeholder={
                assignOperatorLoading
                  ? 'Checking available operators...'
                  : assignOperatorOptions.length === 0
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
                assignOperatorLoading
                  ? 'Checking operator availability...'
                  : `${assignOperatorOptions.length} operator(s) free for assignment.`
              }
              disabled={assignSubmitting || assignOperatorLoading}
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
              helperText="Backend validates travel minutes when a village route is configured."
              fullWidth
              disabled={assignSubmitting}
            />
          </div>
        </form>
      </Modal>

      {/* Priority Approval Modal */}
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
