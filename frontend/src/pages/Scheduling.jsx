import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ClipboardList,
  RefreshCw,
  Tractor,
  UserCheck,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import ViewToggle from '../components/ViewToggle';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import RainfallPanel from '../components/RainfallPanel';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import {
  bookingsApi,
  equipmentApi,
  operatorsApi,
  schedulingApi,
  villagesApi,
} from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
}

export default function Scheduling() {
  const { role } = useAuth();
  const canApprovePriority = role === ROLES.ADMIN || role === ROLES.MANAGER;

  const [selectedDate, setSelectedDate] = useState('');
  const [conflictsView, setConflictsView] = useState('table');
  const [schedule, setSchedule] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [allEquipment, setAllEquipment] = useState([]);
  const [assignEquipmentOptions, setAssignEquipmentOptions] = useState([]);
  const [conflicts, setConflicts] = useState([]);
  const [pendingBookings, setPendingBookings] = useState([]);
  const [operators, setOperators] = useState([]);
  const [villages, setVillages] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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

  const loadAll = useCallback(async (dateValue) => {
    setLoading(true);
    setError('');
    const dateParams = dateValue ? { date: dateValue } : undefined;
    try {
      const [schedRes, availRes, eqRes, conflictRes, pendingRes, opRes, villageRes] =
        await Promise.all([
          schedulingApi.getSchedule(dateParams),
          schedulingApi.getAvailability(dateParams),
          equipmentApi.list().catch(() => []),
          schedulingApi.getConflicts(dateParams).catch(() => []),
          bookingsApi.listPending().catch(() => []),
          operatorsApi.list().catch(() => []),
          villagesApi.list().catch(() => []),
        ]);
      setSchedule(schedRes);
      setAvailability(availRes);
      setAllEquipment(eqRes);
      setConflicts(conflictRes);
      setPendingBookings(pendingRes);
      setOperators(opRes);
      setVillages(villageRes);
    } catch (err) {
      setError(err?.message || 'Failed to load scheduling data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const dateParams = selectedDate ? { date: selectedDate } : undefined;
    Promise.all([
      schedulingApi.getSchedule(dateParams),
      schedulingApi.getAvailability(dateParams),
      equipmentApi.list().catch(() => []),
      schedulingApi.getConflicts(dateParams).catch(() => []),
      bookingsApi.listPending().catch(() => []),
      operatorsApi.list().catch(() => []),
      villagesApi.list().catch(() => []),
    ])
      .then(([schedRes, availRes, eqRes, conflictRes, pendingRes, opRes, villageRes]) => {
        if (!active) return;
        setSchedule(schedRes);
        setAvailability(availRes);
        setAllEquipment(eqRes);
        setConflicts(conflictRes);
        setPendingBookings(pendingRes);
        setOperators(opRes);
        setVillages(villageRes);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load scheduling data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDate]);

  const openAssignModal = (booking) => {
    const startTime = booking.requested_date
      ? `${String(booking.requested_date).slice(0, 10)}T08:00`
      : '';
    const endTime = booking.requested_date
      ? `${String(booking.requested_date).slice(0, 10)}T12:00`
      : '';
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
  };

  // Auto-fetch matching-type & available equipment whenever the assign modal window changes
  useEffect(() => {
    if (!assigningBooking || !assignForm.start_time || !assignForm.end_time) return;
    if (assignForm.end_time <= assignForm.start_time) return;
    let active = true;
    schedulingApi
      .getAvailability({
        start_time: assignForm.start_time,
        end_time: assignForm.end_time,
        equipment_type: assigningBooking.equipment_type || undefined,
      })
      .then((list) => {
        if (!active) return;
        setAssignEquipmentOptions(list);
      })
      .catch(() => {
        if (active) setAssignEquipmentOptions([]);
      });
    return () => {
      active = false;
    };
  }, [assigningBooking, assignForm.start_time, assignForm.end_time]);

  const validateAssign = () => {
    const errors = {};
    if (!assignForm.equipment_id) errors.equipment_id = 'Select equipment.';
    if (!assignForm.operator_id) errors.operator_id = 'Select an operator.';
    if (!assignForm.start_time) errors.start_time = 'Select start time.';
    if (!assignForm.end_time) errors.end_time = 'Select end time.';
    if (
      assignForm.start_time &&
      assignForm.end_time &&
      assignForm.end_time <= assignForm.start_time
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
        operator_id: assignForm.operator_id,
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
      render: (row) =>
        row.queue_position ?? row.booking_order ? `#${row.queue_position ?? row.booking_order}` : '—',
    },
    {
      key: 'equipment',
      label: 'Equipment',
      render: (row) => row.equipment_name || row.equipment?.name || row.equipment_type || '—',
    },
    {
      key: 'operator',
      label: 'Operator',
      render: (row) => row.operator_name || row.operator?.name || '—',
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
      render: (row) => row.start_time || '—',
    },
    {
      key: 'end_time',
      label: 'End Time',
      render: (row) => row.end_time || '—',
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
      key: 'name',
      label: 'Equipment',
      render: (row) => row.name || row.equipment_name || '—',
    },
    {
      key: 'type',
      label: 'Type',
      render: (row) => row.type || row.equipment_type || '—',
    },
    {
      key: 'status',
      label: 'Backend Availability',
      render: (row) => {
        const isAvailable =
          row.is_available === true ||
          String(row.availability_status || row.status || '').toLowerCase() === 'available';
        return (
          <StatusBadge
            status={row.availability_status || row.status || (isAvailable ? 'Available' : 'Unavailable')}
            variant={isAvailable ? 'success' : 'danger'}
          />
        );
      },
    },
    {
      key: 'reason',
      label: 'Note',
      render: (row) => row.unavailable_reason || row.note || '—',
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
      render: (row) => row.equipment_type || row.equipmentType || '—',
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

  const conflictColumns = [
    { key: 'type', label: 'Conflict Type', render: (row) => row.type || 'Overlap' },
    { key: 'equipment', label: 'Equipment', render: (row) => row.equipment_name || row.equipment || '—' },
    { key: 'operator', label: 'Operator', render: (row) => row.operator_name || row.operator || '—' },
    { key: 'message', label: 'Details', render: (row) => row.message || row.description || '—' },
  ];

  // Build full equipment status list combining DB status + slot availability
  const availableIds = new Set(availability.map((item) => String(getId(item))));
  const equipmentStatusRows = (allEquipment.length > 0 ? allEquipment : availability).map((eq) => {
    const status = String(eq.status || 'available').toLowerCase();
    const isSlotFree = availableIds.has(String(getId(eq)));
    const isAvailable = status === 'available' && isSlotFree;
    const displayStatus =
      status === 'maintenance'
        ? 'Maintenance'
        : status === 'retired'
        ? 'Retired'
        : status === 'in_use'
        ? 'In Use'
        : status === 'booked' || !isSlotFree
        ? 'Booked'
        : 'Available';
    return {
      ...eq,
      type: eq.equipment_type ?? eq.type,
      is_available: isAvailable,
      availability_status: displayStatus,
      unavailable_reason:
        displayStatus === 'Available'
          ? 'Ready for assignment'
          : displayStatus === 'Booked'
          ? 'Scheduled for a booking'
          : displayStatus,
    };
  });

  // Assign modal dropdown only shows matching equipment_type that is available for this slot
  const equipmentOptions = assignEquipmentOptions.map((item) => ({
    value: String(getId(item)),
    label: `${item.name || item.equipment_name || `Equipment ${getId(item)}`} — Available`,
  }));

  const operatorOptions = operators.map((op) => ({
    value: String(getId(op)),
    label: op.availability_status
      ? `${op.name} (${op.availability_status})`
      : op.name,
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
            <Button
              variant="outline"
              icon={RefreshCw}
              onClick={() => loadAll(selectedDate)}
              disabled={loading}
            >
              Refresh
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && (
        <ErrorBanner message={error} onRetry={() => loadAll(selectedDate)} />
      )}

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
              Displayed transparently in backend queue order with any approved group rate or priority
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
            rows={equipmentStatusRows}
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
              disabled={assignSubmitting}
            >
              {assignSubmitting ? 'Assigning...' : 'Confirm Assignment'}
            </Button>
          </>
        }
      >
        <form id="assign-form" onSubmit={handleAssignSubmit} noValidate>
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
              placeholder="Select equipment"
              options={equipmentOptions}
              value={assignForm.equipment_id}
              onChange={(e) => {
                setAssignForm((p) => ({ ...p, equipment_id: e.target.value }));
                setAssignErrors((p) => ({ ...p, equipment_id: '' }));
              }}
              error={assignErrors.equipment_id}
              helperText={
                assignEquipmentOptions.length === 0
                  ? `No available ${assigningBooking?.equipment_type || 'matching'} equipment for this time slot.`
                  : `Showing only available ${assigningBooking?.equipment_type || 'matching'} equipment.`
              }
              required
              disabled={assignSubmitting}
            />
            <InputField
              label="Operator"
              name="operator_id"
              as="select"
              placeholder="Select operator"
              options={operatorOptions}
              value={assignForm.operator_id}
              onChange={(e) => {
                setAssignForm((p) => ({ ...p, operator_id: e.target.value }));
                setAssignErrors((p) => ({ ...p, operator_id: '' }));
              }}
              error={assignErrors.operator_id}
              required
              disabled={assignSubmitting}
            />
            <InputField
              label="Start Time"
              name="start_time"
              type="datetime-local"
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
