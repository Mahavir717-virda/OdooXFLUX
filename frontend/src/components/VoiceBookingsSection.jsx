import { useCallback, useEffect, useState } from 'react';
import { Check, Eye, PhoneCall, RefreshCw, X } from 'lucide-react';
import Button from './Button';
import DataTable from './DataTable';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { ErrorBanner, SuccessBanner } from './StateMessage';
import { formatLabel } from '../config/bookingOptions';
import { bookingsApi } from '../services/api';

function formatDateOnly(value) {
  if (!value) return '—';
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function VoiceBookingsSection() {
  const [voiceBookings, setVoiceBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);

  const loadVoiceBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const all = await bookingsApi.list();
      setVoiceBookings(
        all.filter((b) => String(b.request_source || '').toLowerCase() === 'voice')
      );
    } catch (err) {
      setError(err?.message || 'Failed to load AI voice bookings.');
      setVoiceBookings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVoiceBookings();
  }, [loadVoiceBookings]);

  const handleApprove = async (booking) => {
    setBusyId(booking.id);
    setError('');
    setSuccess('');
    try {
      await bookingsApi.update(booking.id, { status: 'confirmed' });
      setSuccess(`Voice booking #${booking.id} approved and confirmed.`);
      await loadVoiceBookings();
    } catch (err) {
      setError(err?.message || 'Failed to approve voice booking.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (booking) => {
    setBusyId(booking.id);
    setError('');
    setSuccess('');
    try {
      await bookingsApi.cancel(booking.id, {
        reason: 'Rejected by manager from AI Voice Bookings',
      });
      setSuccess(`Voice booking #${booking.id} rejected.`);
      await loadVoiceBookings();
    } catch (err) {
      setError(err?.message || 'Failed to reject voice booking.');
    } finally {
      setBusyId(null);
    }
  };

  const columns = [
    {
      key: 'farmer_name',
      label: 'Farmer',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.farmer_name || '—'}</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted, #64748b)' }}>
            {row.farmer_phone || '—'}
          </div>
        </div>
      ),
    },
    { key: 'village_name', label: 'Village', render: (row) => row.village_name || '—' },
    { key: 'crop', label: 'Crop', render: (row) => formatLabel(row.crop) },
    {
      key: 'equipment_type',
      label: 'Equipment',
      render: (row) => formatLabel(row.equipment_type),
    },
    {
      key: 'area_acres',
      label: 'Area (Acres)',
      render: (row) => (row.area_acres != null ? `${row.area_acres} ac` : '—'),
    },
    {
      key: 'requested_date',
      label: 'Requested Date',
      render: (row) => formatDateOnly(row.requested_date),
    },
    {
      key: 'request_source',
      label: 'Source',
      render: () => <span className="badge badge-info">Voice</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'pending'} />,
    },
    {
      key: 'voice_call_sid',
      label: 'Call Ref',
      render: (row) =>
        row.voice_call_sid ? (
          <code style={{ fontSize: '0.75rem' }}>{row.voice_call_sid.slice(0, 12)}…</code>
        ) : (
          '—'
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const isPending = String(row.status || '').toLowerCase() === 'pending';
        const isBusy = busyId === row.id;
        return (
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setSelectedBooking(row)}
              title="View details & transcript"
            >
              <Eye size={14} />
            </Button>
            {isPending && (
              <>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={isBusy}
                  onClick={() => handleApprove(row)}
                  title="Approve booking"
                >
                  <Check size={14} /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={isBusy}
                  onClick={() => handleReject(row)}
                  title="Reject booking"
                >
                  <X size={14} /> Reject
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <section className="card" style={{ marginTop: '1.5rem' }}>
      <div
        className="card-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <PhoneCall size={18} />
          <h3 className="card-title" style={{ margin: 0 }}>
            AI Voice Bookings
          </h3>
        </div>
        <Button size="sm" variant="secondary" onClick={loadVoiceBookings} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </Button>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      <DataTable
        columns={columns}
        rows={voiceBookings}
        loading={loading}
        emptyTitle="No AI voice bookings yet"
        emptyDescription="Bookings created by farmers calling the Hindi AI voice assistant will appear here."
      />

      {selectedBooking && (
        <Modal
          open={Boolean(selectedBooking)}
          onClose={() => setSelectedBooking(null)}
          title={`AI Voice Booking #${selectedBooking.id}`}
        >
          <div style={{ display: 'grid', gap: '0.6rem', fontSize: '0.92rem' }}>
            <div>
              <strong>Farmer:</strong> {selectedBooking.farmer_name || '—'} (
              {selectedBooking.farmer_phone || '—'})
            </div>
            <div>
              <strong>Village:</strong> {selectedBooking.village_name || '—'}
            </div>
            <div>
              <strong>Equipment:</strong> {formatLabel(selectedBooking.equipment_type)}
            </div>
            <div>
              <strong>Crop:</strong> {formatLabel(selectedBooking.crop)}
            </div>
            <div>
              <strong>Area:</strong>{' '}
              {selectedBooking.area_acres != null ? `${selectedBooking.area_acres} acres` : '—'}
            </div>
            <div>
              <strong>Requested Date:</strong> {formatDateOnly(selectedBooking.requested_date)}
            </div>
            <div>
              <strong>Call Reference:</strong>{' '}
              <code>{selectedBooking.voice_call_sid || '—'}</code>
            </div>
            <div>
              <strong>Status:</strong> <StatusBadge status={selectedBooking.status} />
            </div>
            <div>
              <strong>Call Transcript:</strong>
              <pre
                style={{
                  marginTop: '0.35rem',
                  padding: '0.75rem',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  whiteSpace: 'pre-wrap',
                  maxHeight: '220px',
                  overflowY: 'auto',
                  fontSize: '0.82rem',
                }}
              >
                {selectedBooking.voice_transcript || 'No transcript stored for this call.'}
              </pre>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
