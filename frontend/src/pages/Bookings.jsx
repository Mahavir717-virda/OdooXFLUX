import { useCallback, useEffect, useMemo, useState } from 'react';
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
import StatusBadge from '../components/StatusBadge';
import BookingFormModal from '../components/BookingFormModal';
import { EQUIPMENT_TYPES, formatLabel } from '../config/bookingOptions';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { bookingsApi, farmersApi, villagesApi } from '../services/api';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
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
  const [bookings, setBookings] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [villages, setVillages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [villageFilter, setVillageFilter] = useState('');
  const [equipmentFilter, setEquipmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [viewingBooking, setViewingBooking] = useState(null);
  const [cancellingBooking, setCancellingBooking] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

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

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bookingList, farmerList, villageList] = await Promise.all([
        bookingsApi.list(),
        canManageBookings || role === ROLES.FARMER
          ? farmersApi.list().catch(() => [])
          : Promise.resolve([]),
        villagesApi.list().catch(() => []),
      ]);
      setBookings(bookingList);
      setFarmers(farmerList);
      setVillages(villageList);
    } catch (err) {
      setError(err?.message || 'Failed to load bookings.');
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      bookingsApi.list(),
      canManageBookings || role === ROLES.FARMER
        ? farmersApi.list().catch(() => [])
        : Promise.resolve([]),
      villagesApi.list().catch(() => []),
    ])
      .then(([bookingList, farmerList, villageList]) => {
        if (!active) return;
        setBookings(bookingList);
        setFarmers(farmerList);
        setVillages(villageList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load bookings.');
        setBookings([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

      if (!query) return true;
      const bookingCode = String(b.booking_code || b.booking_number || getId(b) || '').toLowerCase();
      const farmerName = String(b.farmer_name || b.farmer?.name || '').toLowerCase();
      const villageName = String(b.village_name || b.village?.name || '').toLowerCase();
      return (
        bookingCode.includes(query) ||
        farmerName.includes(query) ||
        villageName.includes(query) ||
        formatBookingEquipment(b).toLowerCase().includes(query)
      );
    });
  }, [bookings, search, fromDate, toDate, villageFilter, equipmentFilter, statusFilter]);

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
  };

  const villageOptions = villages.map((v) => ({
    value: String(getId(v)),
    label: v.district ? `${v.name} (${v.district})` : v.name,
  }));

  const columns = [
    {
      key: 'id',
      label: 'Booking ID',
      render: (row) => row.booking_code || row.booking_number || `#${getId(row)}`,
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
      label: 'Equipment',
      render: (row) => formatBookingEquipment(row),
    },
    {
      key: 'crop',
      label: 'Crop',
      render: (row) =>
        row.crop ? row.crop.charAt(0).toUpperCase() + row.crop.slice(1) : '—',
    },
    {
      key: 'area_acres',
      label: 'Area (Acres)',
      render: (row) => row.area_acres ?? row.area ?? '—',
    },
    {
      key: 'requested_date',
      label: 'Requested Date',
      render: (row) =>
        row.requested_date ? formatDateOnly(row.requested_date) : '—',
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Pending'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const isCancelled = String(row.status || '').toLowerCase() === 'cancelled';
        const isCompleted = String(row.status || '').toLowerCase() === 'completed';
        return (
          <div className="row-actions">
            <button
              type="button"
              className="icon-btn"
              title="View details"
              aria-label="View booking details"
              onClick={() => setViewingBooking(row)}
            >
              <Eye size={15} />
            </button>
            {!isCancelled && !isCompleted && (
              <>
                <button
                  type="button"
                  className="icon-btn"
                  title="Edit booking"
                  aria-label="Edit booking"
                  onClick={() => {
                    setEditingBooking(row);
                    setFormError('');
                    setFormOpen(true);
                  }}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Cancel booking"
                  aria-label="Cancel booking"
                  onClick={() => {
                    setCancellingBooking(row);
                    setCancelReason('');
                  }}
                >
                  <Ban size={15} />
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Bookings"
        description="Manage farmer rental requests, crops, sources, and scheduling queue."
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
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchBooking"
              placeholder="Search booking ID, farmer, or village..."
              className="filter-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <InputField
              name="fromDate"
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <InputField
              name="toDate"
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
            <InputField
              name="villageFilter"
              as="select"
              placeholder="All Villages"
              options={villageOptions}
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
            />
            <InputField
              name="equipmentFilter"
              as="select"
              placeholder="All Equipment"
              options={EQUIPMENT_TYPES}
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value)}
            />
            <InputField
              name="statusFilter"
              as="select"
              placeholder="All Statuses"
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
            {(search || fromDate || toDate || villageFilter || equipmentFilter || statusFilter) && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            )}
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={filteredBookings}
          loading={loading}
          emptyIcon={ClipboardList}
          emptyTitle="No bookings found"
          emptyDescription={
            search || fromDate || toDate || villageFilter || equipmentFilter || statusFilter
              ? 'No bookings match your current filters.'
              : 'Click "Create Booking" to log a new equipment rental request.'
          }
        />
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

      <Modal
        isOpen={Boolean(viewingBooking)}
        title="Booking Details"
        subtitle={
          viewingBooking
            ? viewingBooking.booking_code || viewingBooking.booking_number || `ID #${getId(viewingBooking)}`
            : undefined
        }
        onClose={() => setViewingBooking(null)}
        footer={
          <Button variant="outline" onClick={() => setViewingBooking(null)}>
            Close
          </Button>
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
            {viewingBooking.voice_note_url && (
              <div className="detail-item detail-item-full">
                <span className="detail-label">Voice Note</span>
                <span className="detail-value">
                  <a
                    href={viewingBooking.voice_note_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--color-primary)', textDecoration: 'underline' }}
                  >
                    Open voice note
                  </a>
                </span>
              </div>
            )}
            {viewingBooking.confirmation_message_hi && (
              <div className="detail-item detail-item-full">
                <span className="detail-label">Hindi Confirmation</span>
                <span className="detail-value">{viewingBooking.confirmation_message_hi}</span>
              </div>
            )}
            <div className="detail-item detail-item-full">
              <span className="detail-label">Notes</span>
              <span className="detail-value">{viewingBooking.notes || '—'}</span>
            </div>
          </div>
        )}
      </Modal>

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

      <Modal
        isOpen={bulkOpen}
        title="Bulk Group Booking"
        subtitle="Create identical bookings for multiple farmers at once (e.g. sarpanch / village group)."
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
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, maxHeight: 120, overflowY: 'auto', padding: 8, border: '1px solid var(--color-border)', borderRadius: 8 }}>
                {farmers.map((f) => {
                  const fid = String(getId(f));
                  const checked = bulkFarmerIds.includes(fid);
                  return (
                    <label key={fid} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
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
