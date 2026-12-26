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

export default function Bookings() {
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

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bookingList, farmerList, villageList] = await Promise.all([
        bookingsApi.list(),
        farmersApi.list().catch(() => []),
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
      farmersApi.list().catch(() => []),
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
      const eqType = String(b.equipment_type || b.equipmentType || '').toLowerCase();
      const status = String(b.status || '').toLowerCase();
      const reqDate = b.requested_date ? String(b.requested_date).slice(0, 10) : '';

      if (villageFilter && vId !== villageFilter) return false;
      if (equipmentFilter && eqType !== equipmentFilter.toLowerCase()) return false;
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
        eqType.includes(query)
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
        await bookingsApi.create(payload);
        setSuccess('Booking created successfully.');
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
      render: (row) => formatLabel(row.equipment_type || row.equipmentType),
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
        row.requested_date ? String(row.requested_date).slice(0, 10) : '—',
    },
    {
      key: 'request_source',
      label: 'Source',
      render: (row) => formatLabel(row.request_source || row.source),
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
              <span className="detail-label">Equipment Type</span>
              <span className="detail-value">
                {viewingBooking.equipment_type || viewingBooking.equipmentType || '—'}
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
              <span className="detail-label">Request Source</span>
              <span className="detail-value">
                {viewingBooking.request_source || viewingBooking.source || '—'}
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
    </div>
  );
}
