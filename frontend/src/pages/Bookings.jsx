import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  ClipboardList,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import ActionMenu from '../components/ActionMenu';
import BookingFormModal from '../components/BookingFormModal';
import { EQUIPMENT_TYPES, formatLabel } from '../config/bookingOptions';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { bookingsApi, farmersApi, villagesApi } from '../services/api';
import '../components/Bookings.css';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const PRIORITY_OPTIONS = [
  { value: 'priority', label: 'Priority Approved' },
  { value: 'standard', label: 'Standard Queue' },
];

function getId(item) {
  return item?.id ?? item?._id;
}

function formatDateOnly(value) {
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

function formatBookingEquipment(row) {
  const items = Array.isArray(row?.rental_items) ? row.rental_items : [];
  if (items.length > 0) {
    const labels = items
      .map((item) => item?.label || formatLabel(item?.equipment_type || item?.type))
      .filter(Boolean);
    if (labels.length > 0) return Array.from(new Set(labels)).join(', ');
  }
  return formatLabel(row?.equipment_type || row?.equipmentType);
}

function bookingMatchesEquipment(row, filterVal) {
  const target = String(filterVal || '').toLowerCase();
  if (!target) return true;
  const items = Array.isArray(row?.rental_items) ? row.rental_items : [];
  if (items.some((item) => String(item?.equipment_type || item?.type || '').toLowerCase() === target)) {
    return true;
  }
  return String(row?.equipment_type || row?.equipmentType || '').toLowerCase() === target;
}

export default function Bookings() {
  const { role } = useAuth();
  const canManageBookings = role === ROLES.ADMIN || role === ROLES.MANAGER;
  const canCreateBooking = canManageBookings || role === ROLES.FARMER;
  const canOpenSchedule = canManageBookings || role === ROLES.OPERATOR;

  const [allBookings, setAllBookings] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [villages, setVillages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters (village, equipment_type, status are passed to backend API)
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [villageFilter, setVillageFilter] = useState('');
  const [equipmentFilter, setEquipmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Details modal (loads full booking + live assignments from GET /bookings/:id)
  const [viewingBooking, setViewingBooking] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Cancel modal
  const [cancellingBooking, setCancellingBooking] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Bulk group booking modal (admin/manager only)
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFarmerIds, setBulkFarmerIds] = useState([]);
  const [bulkForm, setBulkForm] = useState({
    village_id: '',
    equipment_type: 'seed_drill',
    crop: 'soybean',
    requested_date: '',
    area_acres: '',
    notes: '',
  });
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState('');

  const serverParams = useMemo(() => {
    const p = {};
    if (villageFilter) p.village_id = villageFilter;
    if (equipmentFilter) p.equipment_type = equipmentFilter;
    if (statusFilter) p.status = statusFilter;
    return Object.keys(p).length ? p : undefined;
  }, [villageFilter, equipmentFilter, statusFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [unfilteredList, filteredList, farmerList, villageList] = await Promise.all([
        bookingsApi.list(),
        serverParams ? bookingsApi.list(serverParams) : Promise.resolve(null),
        canManageBookings || role === ROLES.FARMER
          ? farmersApi.list().catch(() => [])
          : Promise.resolve([]),
        villagesApi.list().catch(() => []),
      ]);
      setAllBookings(unfilteredList);
      setBookings(filteredList ?? unfilteredList);
      setFarmers(farmerList);
      setVillages(villageList);
    } catch (err) {
      setError(err?.message || 'Failed to load bookings.');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, [serverParams, canManageBookings, role]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  // Booking summary counts reconciled from unfiltered live bookings
  const summary = useMemo(() => {
    const counts = {
      pending: 0,
      assigned: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const b of allBookings) {
      const s = String(b.status || '').toLowerCase();
      if (s === 'pending' || s === 'confirmed') counts.pending += 1;
      else if (s === 'assigned') counts.assigned += 1;
      else if (s === 'in_progress') counts.in_progress += 1;
      else if (s === 'completed') counts.completed += 1;
      else if (s === 'cancelled') counts.cancelled += 1;
    }
    return counts;
  }, [allBookings]);

  // Client-side refinements not exposed as query params on GET /api/v1/bookings
  const filteredBookings = useMemo(() => {
    const query = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const vId = String(b.village_id ?? b.village?.id ?? '');
      const status = String(b.status || '').toLowerCase();
      const reqDate = b.requested_date ? formatDateOnly(b.requested_date) : '';

      if (villageFilter && vId !== villageFilter) return false;
      if (equipmentFilter && !bookingMatchesEquipment(b, equipmentFilter)) return false;
      if (statusFilter && status !== statusFilter.toLowerCase()) return false;
      if (fromDate && reqDate && reqDate < fromDate) return false;
      if (toDate && reqDate && reqDate > toDate) return false;
      if (priorityFilter === 'priority' && !b.priority_approved) return false;
      if (priorityFilter === 'standard' && b.priority_approved) return false;

      if (!query) return true;
      const bookingCode = String(b.booking_code || b.booking_number || getId(b) || '').toLowerCase();
      const farmerName = String(b.farmer_name || b.farmer?.name || '').toLowerCase();
      const farmerPhone = String(b.farmer_phone || b.farmer?.phone || '').toLowerCase();
      const villageName = String(b.village_name || b.village?.name || '').toLowerCase();
      return (
        bookingCode.includes(query) ||
        farmerName.includes(query) ||
        villageName.includes(query) ||
        formatBookingEquipment(b).toLowerCase().includes(query)
      );
    });
  }, [bookings, search, fromDate, toDate, priorityFilter]);

  const openDetails = async (row) => {
    setViewingBooking(row);
    setDetailError('');
    setDetailLoading(true);
    try {
      const full = await bookingsApi.getById(getId(row));
      if (full) setViewingBooking(full);
    } catch (err) {
      setDetailError(err?.message || 'Failed to load full booking details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveBooking = async (payload) => {
    setSubmitting(true);
    setFormError('');
    setSuccess('');
    try {
      if (editingBooking) {
        await bookingsApi.update(getId(editingBooking), payload);
        setSuccess('Booking updated successfully.');
      } else {
        const created = await bookingsApi.create(payload);
        setSuccess(
          created?.confirmation_message_hi
            ? `Booking created. ${created.confirmation_message_hi}`
            : 'Booking created successfully.'
        );
      }
      setFormOpen(false);
      setEditingBooking(null);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to save booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!cancellingBooking) return;
    setCancelling(true);
    setError('');
    setSuccess('');
    try {
      await bookingsApi.cancel(getId(cancellingBooking), {
        reason: cancelReason.trim() || undefined,
      });
      setSuccess('Booking cancelled.');
      setCancellingBooking(null);
      setViewingBooking(null);
      setCancelReason('');
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to cancel booking.');
    } finally {
      setCancelling(false);
    }
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    if (!bulkFarmerIds.length || !bulkForm.requested_date) {
      setBulkError('Select at least one farmer and a requested date.');
      return;
    }
    setBulkSaving(true);
    setBulkError('');
    try {
      const created = await bookingsApi.createBulk({
        farmer_ids: bulkFarmerIds,
        ...bulkForm,
        request_source: 'walk_in',
      });
      setSuccess(`${created.length} group bookings created with Hindi confirmations.`);
      setBulkOpen(false);
      setBulkFarmerIds([]);
      await loadData();
    } catch (err) {
      setBulkError(err?.message || 'Failed to create bulk bookings.');
    } finally {
      setBulkSaving(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setFromDate('');
    setToDate('');
    setVillageFilter('');
    setEquipmentFilter('');
    setStatusFilter('');
    setPriorityFilter('');
  };

  const villageOptions = villages.map((v) => ({
    value: String(getId(v)),
    label: v.district ? `${v.name} (${v.district})` : v.name,
  }));

  const hasFilters = Boolean(
    search || fromDate || toDate || villageFilter || equipmentFilter || statusFilter || priorityFilter
  );

  const columns = [
    {
      key: 'id',
      label: 'Booking ID',
      render: (row) => (
        <button
          type="button"
          className="bk-id-btn"
          onClick={() => openDetails(row)}
        >
          {row.booking_code || row.booking_number || `#${getId(row)}`}
        </button>
      ),
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => (
        <div className="bk-farmer-cell">
          <span className="bk-farmer-name">{row.farmer_name || row.farmer?.name || '—'}</span>
          {row.farmer_phone && <span className="bk-meta-sub">{row.farmer_phone}</span>}
        </div>
      ),
    },
    {
      key: 'village',
      label: 'Village',
      render: (row) => row.village_name || row.village?.name || '—',
    },
    {
      key: 'equipment_type',
      label: 'Equipment',
      render: (row) => formatBookingEquipment(row),
    },
    {
      key: 'requested_date',
      label: 'Booking Date',
      render: (row) => (
        <span className="bk-num">
          {row.requested_date ? formatDateOnly(row.requested_date) : '—'}
        </span>
      ),
    },
    {
      key: 'area_acres',
      label: 'Area (Acres)',
      render: (row) => (
        <span className="bk-num">{row.area_acres ?? row.area ?? '—'}</span>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      render: (row) => (
        <div className="bk-priority-stack">
          {row.priority_approved ? (
            <>
              <span className="bk-priority-flag">
                <span className="bk-dot bk-dot--priority" aria-hidden="true" />
                Priority
              </span>
              {row.priority_reason && (
                <span className="bk-meta-sub">{row.priority_reason}</span>
              )}
            </>
          ) : (
            <span className="bk-priority-std">Standard</span>
          )}
          {(row.approved_group_rate || row.group_rate) && (
            <span className="bk-meta-sub">
              Group: ₹{row.approved_group_rate ?? row.group_rate}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <BookingStatus status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const isCancelled = String(row.status || '').toLowerCase() === 'cancelled';
        const isCompleted = String(row.status || '').toLowerCase() === 'completed';
        const canModify = (canManageBookings || role === ROLES.FARMER) && !isCancelled && !isCompleted;
        const items = [
          {
            label: 'View Details',
            icon: Eye,
            onClick: () => openDetails(row),
          },
        ];
        if (canModify) {
          items.push(
            {
              label: 'Edit Booking',
              icon: Pencil,
              onClick: () => {
                setEditingBooking(row);
                setFormError('');
                setFormOpen(true);
              },
            },
            { type: 'separator' },
            {
              label: 'Cancel Booking',
              icon: Ban,
              variant: 'destructive',
              onClick: () => {
                setCancellingBooking(row);
                setCancelReason('');
              },
            }
          );
        }
        return <ActionMenu items={items} label="Booking actions" />;
      },
    },
  ];

  const viewingStatus = String(viewingBooking?.status || '').toLowerCase();
  const canModifyViewing =
    viewingBooking &&
    (canManageBookings || role === ROLES.FARMER) &&
    viewingStatus !== 'cancelled' &&
    viewingStatus !== 'completed';

  return (
    <div className="bk-page">
      <PageHeader
        title="Bookings"
        description="Manage equipment rental requests, priority approvals, group bookings, and assignments."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadData} disabled={loading}>
              Refresh
            </Button>
            {canManageBookings && (
              <Button
                variant="secondary"
                icon={Plus}
                onClick={() => {
                  setBulkError('');
                  setBulkOpen(true);
                }}
              >
                Bulk Group Booking
              </Button>
            )}
            {canCreateBooking && (
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => {
                  setEditingBooking(null);
                  setFormError('');
                  setFormOpen(true);
                }}
              >
                Create Booking
              </Button>
            )}
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      {/* Compact Booking Summary Strip */}
      <section className="bk-summary-strip" aria-label="Booking Overview">
        <div className="bk-summary-cell">
          <span className="bk-summary-label">Pending</span>
          <strong className="bk-summary-num bk-summary-num--pending">
            {loading ? '—' : summary.pending}
          </strong>
        </div>
        <div className="bk-summary-cell">
          <span className="bk-summary-label">Assigned</span>
          <strong className="bk-summary-num bk-summary-num--assigned">
            {loading ? '—' : summary.assigned}
          </strong>
        </div>
        <div className="bk-summary-cell">
          <span className="bk-summary-label">In Progress</span>
          <strong className="bk-summary-num bk-summary-num--progress">
            {loading ? '—' : summary.in_progress}
          </strong>
        </div>
        <div className="bk-summary-cell">
          <span className="bk-summary-label">Completed</span>
          <strong className="bk-summary-num bk-summary-num--completed">
            {loading ? '—' : summary.completed}
          </strong>
        </div>
        <div className="bk-summary-cell">
          <span className="bk-summary-label">Cancelled</span>
          <strong className="bk-summary-num bk-summary-num--cancelled">
            {loading ? '—' : summary.cancelled}
          </strong>
        </div>
      </section>

      {/* Booking Management Table */}
      <section className="bk-panel" aria-label="Booking Management Table">
        <div className="bk-panel-head">
          <div>
            <h3 className="bk-panel-title">All Bookings</h3>
            <p className="bk-panel-subtitle">
              Click any booking ID to inspect farmer info, priority details, and assignment status
            </p>
          </div>
          <span className="bk-panel-count">
            {filteredBookings.length} of {allBookings.length} bookings
          </span>
        </div>

        <div className="bk-filters">
          <div className="bk-filter-search">
            <InputField
              name="searchBooking"
              placeholder="Search farmer name, phone, ID, or village..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="bk-filter-select">
            <InputField
              name="villageFilter"
              as="select"
              placeholder="All Villages"
              options={villageOptions}
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
            />
          </div>
          <div className="bk-filter-select">
            <InputField
              name="equipmentFilter"
              as="select"
              placeholder="All Equipment"
              options={EQUIPMENT_TYPES}
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value)}
            />
          </div>
          <div className="bk-filter-select">
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
          <div className="bk-filter-select">
            <InputField
              name="priorityFilter"
              as="select"
              placeholder="All Priority"
              options={PRIORITY_OPTIONS}
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            />
          </div>
          <div className="bk-filter-date">
            <InputField
              name="fromDate"
              type="date"
              aria-label="Requested from date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="bk-filter-date">
            <InputField
              name="toDate"
              type="date"
              aria-label="Requested to date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </div>

        <div className="bk-table-scroll">
          <DataTable
            columns={columns}
            rows={filteredBookings}
            loading={loading}
            emptyIcon={ClipboardList}
            emptyTitle="No bookings found"
            emptyDescription={
              hasFilters
                ? 'No bookings match your current filters.'
                : 'Click "Create Booking" to log a new equipment rental request.'
            }
          />
        </div>
      </section>

      <BookingFormModal
        isOpen={formOpen}
        editingBooking={editingBooking}
        farmers={farmers}
        villages={villages}
        submitting={submitting}
        apiError={formError}
        onClearError={() => setFormError('')}
        onClose={() => {
          setFormOpen(false);
          setEditingBooking(null);
        }}
        onSubmit={handleSaveBooking}
      />

      {/* Booking Details Modal */}
      <Modal
        isOpen={Boolean(viewingBooking)}
        title="Booking Details"
        subtitle={
          viewingBooking
            ? viewingBooking.booking_code ||
            viewingBooking.booking_number ||
            `Booking #${getId(viewingBooking)}`
            : undefined
        }
        size="lg"
        onClose={() => setViewingBooking(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setViewingBooking(null)}>
              Close
            </Button>
            {canModifyViewing && (
              <>
                <Button
                  variant="secondary"
                  icon={Pencil}
                  onClick={() => {
                    const target = viewingBooking;
                    setViewingBooking(null);
                    setEditingBooking(target);
                    setFormError('');
                    setFormOpen(true);
                  }}
                >
                  Edit Booking
                </Button>
                <Button
                  variant="danger"
                  icon={Ban}
                  onClick={() => {
                    setCancellingBooking(viewingBooking);
                    setCancelReason('');
                  }}
                >
                  Cancel Booking
                </Button>
              </>
            )}
          </>
        }
      >
        {viewingBooking && (
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">Farmer</span>
              <span className="detail-value">
                {viewingBooking.farmer_name || viewingBooking.farmer?.name || '—'}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Village</span>
              <span className="detail-value">
                {viewingBooking.village_name || viewingBooking.village?.name || '—'}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Equipment</span>
              <span className="detail-value">
                {formatBookingEquipment(viewingBooking) || '—'}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Crop & Area</span>
              <span className="detail-value">
                {viewingBooking.crop || '—'} &middot;{' '}
                {viewingBooking.area_acres ?? viewingBooking.area ?? '—'} acres
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Requested Date</span>
              <span className="detail-value">
                {viewingBooking.requested_date
                  ? String(viewingBooking.requested_date).slice(0, 10)
                  : '—'}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Status</span>
              <span className="detail-value">
                <StatusBadge status={viewingBooking.status || 'Pending'} />
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Queue / Priority</span>
              <span className="detail-value">
                {viewingBooking.queue_position ?? viewingBooking.booking_order
                  ? `#${viewingBooking.queue_position ?? viewingBooking.booking_order}`
                  : '—'}
                {viewingBooking.priority_label || viewingBooking.priority
                  ? ` · ${viewingBooking.priority_label || viewingBooking.priority}`
                  : ''}
              </span>
            </div>
            {(viewingBooking.approved_group_rate || viewingBooking.group_rate) && (
              <div className="detail-item">
                <span className="detail-label">Approved Group Rate</span>
                <span className="detail-value">
                  ₹{viewingBooking.approved_group_rate ?? viewingBooking.group_rate}
                </span>
              </div>
            )}

            <div className="bk-detail-grid">
              <div className="bk-detail-item">
                <span className="bk-detail-label">Farmer</span>
                <span className="bk-detail-value">
                  {viewingBooking.farmer_name || viewingBooking.farmer?.name || '—'}
                </span>
                {viewingBooking.farmer_phone && (
                  <span className="bk-meta-sub">{viewingBooking.farmer_phone}</span>
                )}
              </div>
              <div className="bk-detail-item">
                <span className="bk-detail-label">Village</span>
                <span className="bk-detail-value">
                  {viewingBooking.village_name || viewingBooking.village?.name || '—'}
                </span>
              </div>
              <div className="bk-detail-item">
                <span className="bk-detail-label">Requested Equipment</span>
                <span className="bk-detail-value">
                  {formatLabel(viewingBooking.equipment_type || viewingBooking.equipmentType)}
                </span>
              </div>
              <div className="bk-detail-item">
                <span className="bk-detail-label">Requested Date</span>
                <span className="bk-detail-value bk-num">
                  {viewingBooking.requested_date
                    ? formatDateOnly(viewingBooking.requested_date)
                    : '—'}
                </span>
              </div>
              <div className="bk-detail-item">
                <span className="bk-detail-label">Land Area</span>
                <span className="bk-detail-value bk-num">
                  {viewingBooking.area_acres ?? viewingBooking.area ?? '—'} acres
                </span>
              </div>
              <div className="bk-detail-item">
                <span className="bk-detail-label">Crop</span>
                <span className="bk-detail-value">
                  {viewingBooking.crop ? formatLabel(viewingBooking.crop) : '—'}
                </span>
              </div>
              <div className="bk-detail-item">
                <span className="bk-detail-label">Status</span>
                <BookingStatus status={viewingBooking.status} />
              </div>
              <div className="bk-detail-item">
                <span className="bk-detail-label">Priority</span>
                <span className="bk-detail-value">
                  {viewingBooking.priority_approved
                    ? `Priority Approved${viewingBooking.priority_reason ? ` — ${viewingBooking.priority_reason}` : ''}`
                    : 'Standard queue'}
                </span>
              </div>
              {(viewingBooking.approved_group_rate ||
                viewingBooking.applicable_rate_override) && (
                  <div className="bk-detail-item bk-detail-full">
                    <span className="bk-detail-label">Group Booking Rate</span>
                    <span className="bk-detail-value">
                      {viewingBooking.applicable_rate_override?.group_name
                        ? `${viewingBooking.applicable_rate_override.group_name}: `
                        : ''}
                      ₹
                      {viewingBooking.approved_group_rate ??
                        viewingBooking.applicable_rate_override?.special_rate}
                    </span>
                  </div>
                )}
              {viewingBooking.voice_note_url && (
                <div className="bk-detail-item bk-detail-full">
                  <span className="bk-detail-label">Voice Note</span>
                  <a
                    href={viewingBooking.voice_note_url}
                    target="_blank"
                    rel="noreferrer"
                    className="bk-inline-link"
                  >
                    Open voice note
                  </a>
                </div>
              )}
              {viewingBooking.confirmation_message_hi && (
                <div className="bk-detail-item bk-detail-full">
                  <span className="bk-detail-label">Hindi Confirmation</span>
                  <span className="bk-detail-value">
                    {viewingBooking.confirmation_message_hi}
                  </span>
                </div>
              )}
              <div className="bk-detail-item bk-detail-full">
                <span className="bk-detail-label">Notes</span>
                <span className="bk-detail-value">{viewingBooking.notes || '—'}</span>
              </div>
            </div>

            <div className="bk-detail-section">
              <h4 className="bk-detail-section-title">Assigned Equipment & Operator</h4>
              {detailLoading ? (
                <span className="bk-meta-sub">Loading assignment details...</span>
              ) : Array.isArray(viewingBooking.assignments) &&
                viewingBooking.assignments.length > 0 ? (
                viewingBooking.assignments.map((a) => (
                  <div className="bk-assignment-item" key={a.id}>
                    <div className="bk-farmer-cell">
                      <span className="bk-farmer-name">
                        {a.equipment_name || formatLabel(a.equipment_type)}
                      </span>
                      <span className="bk-meta-sub">
                        Operator: {a.operator_name || 'Unassigned'} &middot;{' '}
                        {formatDateTimeIST(a.start_time)} – {formatDateTimeIST(a.end_time)}
                      </span>
                    </div>
                    <BookingStatus status={a.status} />
                  </div>
                ))
              ) : (
                <span className="bk-meta-sub">No machine assigned to this booking yet.</span>
              )}
            </div>

            <div className="bk-detail-links">
              {canOpenSchedule && (
                <Link to="/scheduling" className="bk-inline-link">
                  Open Schedule
                </Link>
              )}
              <Link to="/work-tracking" className="bk-inline-link">
                Open Work Details
              </Link>
            </div>
          </>
        )}
      </Modal>

      {/* Cancel Modal */}
      <Modal
        isOpen={Boolean(cancellingBooking)}
        title="Cancel Booking"
        subtitle="Are you sure you want to cancel this booking?"
        onClose={() => !cancelling && setCancellingBooking(null)}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCancellingBooking(null)}
              disabled={cancelling}
            >
              Keep Booking
            </Button>
            <Button
              variant="danger"
              onClick={handleCancelBooking}
              disabled={cancelling}
            >
              {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
            </Button>
          </>
        }
      >
        <InputField
          label="Cancellation Reason (Optional)"
          name="cancelReason"
          as="textarea"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Optional note for cancelling this booking"
          disabled={cancelling}
        />
      </Modal>

      {/* Bulk Group Booking Modal (Admin / Manager only) */}
      <Modal
        isOpen={bulkOpen}
        title="Bulk Group Booking"
        subtitle="Create identical bookings for multiple farmers at once."
        onClose={() => !bulkSaving && setBulkOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setBulkOpen(false)} disabled={bulkSaving}>
              Cancel
            </Button>
            <Button type="submit" form="bulk-booking-form" variant="primary" disabled={bulkSaving}>
              {bulkSaving ? 'Creating...' : `Create ${bulkFarmerIds.length || ''} Bookings`}
            </Button>
          </>
        }
      >
        <form id="bulk-booking-form" onSubmit={handleBulkSubmit} noValidate>
          {bulkError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={bulkError} onClose={() => setBulkError('')} />
            </div>
          )}
          <div className="form-grid">
            <div className="form-field" style={{ gridColumn: '1 / -1' }}>
              <span className="form-label">Select Farmers *</span>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  maxHeight: 120,
                  overflowY: 'auto',
                  padding: 8,
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                }}
              >
                {farmers.map((f) => {
                  const fid = String(getId(f));
                  const checked = bulkFarmerIds.includes(fid);
                  return (
                    <label
                      key={fid}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBulkFarmerIds((prev) =>
                            checked ? prev.filter((id) => id !== fid) : [...prev, fid]
                          )
                        }
                      />
                      <span>{f.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <InputField
              label="Village"
              name="bulkVillage"
              as="select"
              placeholder="Select village"
              options={villageOptions}
              value={bulkForm.village_id}
              onChange={(e) => setBulkForm((p) => ({ ...p, village_id: e.target.value }))}
            />
            <InputField
              label="Equipment Type"
              name="bulkEquip"
              as="select"
              options={EQUIPMENT_TYPES}
              value={bulkForm.equipment_type}
              onChange={(e) => setBulkForm((p) => ({ ...p, equipment_type: e.target.value }))}
            />
            <InputField
              label="Crop"
              name="bulkCrop"
              as="select"
              options={[
                { value: 'soybean', label: 'Soybean' },
                { value: 'wheat', label: 'Wheat' },
              ]}
              value={bulkForm.crop}
              onChange={(e) => setBulkForm((p) => ({ ...p, crop: e.target.value }))}
            />
            <InputField
              label="Requested Date"
              name="bulkDate"
              type="date"
              value={bulkForm.requested_date}
              onChange={(e) => setBulkForm((p) => ({ ...p, requested_date: e.target.value }))}
              required
            />
            <InputField
              label="Default Area (Acres)"
              name="bulkArea"
              type="number"
              min="0.1"
              step="0.1"
              value={bulkForm.area_acres}
              onChange={(e) => setBulkForm((p) => ({ ...p, area_acres: e.target.value }))}
            />
            <InputField
              label="Notes (Optional)"
              name="bulkNotes"
              value={bulkForm.notes}
              onChange={(e) => setBulkForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
