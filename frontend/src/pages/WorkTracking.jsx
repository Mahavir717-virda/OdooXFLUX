import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Play,
  RefreshCw,
  Timer,
  Upload,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { API_BASE_URL, workTrackingApi } from '../services/api';

function getId(item) {
  return item?.booking_id ?? item?.id ?? item?._id;
}

export default function WorkTracking() {
  const { role } = useAuth();
  const isFarmer = role === ROLES.FARMER;

  const [activeTab, setActiveTab] = useState(isFarmer ? 'confirmations' : 'jobs');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Start Job Modal
  const [startingJob, setStartingJob] = useState(null);
  const [startMeter, setStartMeter] = useState('');
  const [startError, setStartError] = useState('');
  const [starting, setStarting] = useState(false);

  // Complete Job Modal
  const [completingJob, setCompletingJob] = useState(null);
  const [completeForm, setCompleteForm] = useState({
    end_meter_reading: '',
    actual_hours: '',
    actual_area_acres: '',
    notes: '',
    photo_url: '',
  });
  const [completeErrors, setCompleteErrors] = useState({});
  const [completeError, setCompleteError] = useState('');
  const [completing, setCompleting] = useState(false);

  // Farmer Confirmation / Detail Modal
  const [confirmingJob, setConfirmingJob] = useState(null);
  const [confirmNote, setConfirmNote] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await workTrackingApi.list();
      setJobs(list);
    } catch (err) {
      setError(err?.message || 'Failed to load work tracking jobs.');
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    workTrackingApi
      .list()
      .then((list) => {
        if (active) setJobs(list);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load work tracking jobs.');
        setJobs([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleStartJob = async (e) => {
    e.preventDefault();
    if (startMeter === '' || Number(startMeter) < 0) {
      setStartError('Enter a valid starting meter reading (0 or greater).');
      return;
    }
    setStarting(true);
    setStartError('');
    setSuccess('');
    try {
      await workTrackingApi.startJob(getId(startingJob), {
        start_meter_reading: Number(startMeter),
      });
      setSuccess('Job started with starting meter reading recorded.');
      setStartingJob(null);
      setStartMeter('');
      await loadJobs();
    } catch (err) {
      setStartError(err?.message || 'Failed to start job.');
    } finally {
      setStarting(false);
    }
  };

  const openCompleteModal = (job) => {
    setCompletingJob(job);
    setCompleteForm({
      end_meter_reading: '',
      actual_hours: '',
      actual_area_acres: job.area_acres ?? job.planned_area_acres ?? '',
      notes: '',
      photo_url: job.photo_url || '',
    });
    setCompleteErrors({});
    setCompleteError('');
  };

  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    const startReading = Number(
      completingJob?.start_meter_reading ?? completingJob?.startMeter ?? 0
    );

    if (completeForm.end_meter_reading === '' || Number(completeForm.end_meter_reading) < 0) {
      errors.end_meter_reading = 'Enter a valid ending meter reading.';
    } else if (
      completingJob?.start_meter_reading !== undefined &&
      Number(completeForm.end_meter_reading) < startReading
    ) {
      errors.end_meter_reading = `Ending reading must be ≥ starting reading (${startReading}).`;
    }

    if (completeForm.actual_hours === '' || Number(completeForm.actual_hours) <= 0) {
      errors.actual_hours = 'Enter actual working hours (> 0).';
    }
    if (
      completeForm.actual_area_acres === '' ||
      Number(completeForm.actual_area_acres) <= 0
    ) {
      errors.actual_area_acres = 'Enter actual completed area in acres (> 0).';
    }

    setCompleteErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setCompleting(true);
    setCompleteError('');
    setSuccess('');

    try {
      await workTrackingApi.completeJob(getId(completingJob), {
        end_meter: Number(completeForm.end_meter_reading),
        end_meter_reading: Number(completeForm.end_meter_reading),
        actual_hours: Number(completeForm.actual_hours),
        actual_area_acres: Number(completeForm.actual_area_acres),
        photo_url: completeForm.photo_url.trim() || undefined,
        notes: completeForm.notes.trim() || undefined,
      }).then((res) => {
        const parts = ['Work completed.'];
        if (res?.invoice?.id) parts.push(`Invoice #${res.invoice.id} generated automatically.`);
        else if (res?.invoice_error) parts.push(`(Invoice not generated: ${res.invoice_error})`);
        if (res?.follow_up_booking)
          parts.push(`Straw reaper follow-up booking #${res.follow_up_booking.id} created automatically.`);
        setSuccess(parts.join(' '));
      });
      setCompletingJob(null);
      await loadJobs();
    } catch (err) {
      setCompleteError(err?.message || 'Failed to submit work completion.');
    } finally {
      setCompleting(false);
    }
  };

  const handleConfirmJob = async () => {
    if (!confirmingJob) return;
    setConfirming(true);
    setConfirmError('');
    setSuccess('');
    try {
      await workTrackingApi.confirmJob(getId(confirmingJob), {
        confirmed: true,
        note: confirmNote.trim() || undefined,
      });
      setSuccess('Work completion confirmed.');
      setConfirmingJob(null);
      setConfirmNote('');
      await loadJobs();
    } catch (err) {
      setConfirmError(err?.message || 'Failed to confirm completed work.');
    } finally {
      setConfirming(false);
    }
  };

  const jobColumns = [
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
      key: 'equipment',
      label: 'Equipment',
      render: (row) => row.equipment_name || row.equipment?.name || '—',
    },
    {
      key: 'scheduled_time',
      label: 'Scheduled Time',
      render: (row) => row.scheduled_time || row.start_time || '—',
    },
    {
      key: 'booking',
      label: 'Booking Details',
      render: (row) => {
        const crop = row.crop || '';
        const area = row.planned_area_acres ?? row.area_acres;
        const code = row.booking_code || row.booking_id;
        return [code ? `#${code}` : null, crop, area ? `${area} ac` : null]
          .filter(Boolean)
          .join(' · ') || '—';
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Scheduled'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const status = String(row.status || '').toLowerCase();
        const isOperator = role === ROLES.OPERATOR;
        const canStart =
          isOperator &&
          (status === 'scheduled' ||
            status === 'assigned' ||
            status === 'en_route' ||
            status === 'pending');
        const canComplete =
          isOperator &&
          (status === 'in progress' || status === 'in_progress' || status === 'started');

        return (
          <div className="row-actions">
            {canStart && (
              <Button
                variant="secondary"
                size="sm"
                icon={Play}
                onClick={() => {
                  setStartingJob(row);
                  setStartMeter(row.equipment_meter_reading ?? '');
                  setStartError('');
                }}
              >
                Start Job
              </Button>
            )}
            {canComplete && (
              <Button
                variant="primary"
                size="sm"
                icon={Upload}
                onClick={() => openCompleteModal(row)}
              >
                Complete
              </Button>
            )}
            <button
              type="button"
              className="icon-btn"
              title="View details"
              aria-label="View job details"
              onClick={() => {
                setConfirmingJob(row);
                setConfirmNote('');
                setConfirmError('');
              }}
            >
              <Eye size={15} />
            </button>
          </div>
        );
      },
    },
  ];

  const confirmationColumns = [
    {
      key: 'booking',
      label: 'Booking',
      render: (row) => row.booking_code || `#${row.booking_id || getId(row)}`,
    },
    {
      key: 'equipment',
      label: 'Equipment',
      render: (row) => row.equipment_name || row.equipment?.name || '—',
    },
    {
      key: 'meter',
      label: 'Meter (Start → End)',
      render: (row) =>
        row.start_meter_reading !== undefined || row.end_meter_reading !== undefined
          ? `${row.start_meter_reading ?? '—'} → ${row.end_meter_reading ?? '—'}`
          : '—',
    },
    {
      key: 'actual_hours',
      label: 'Actual Hours',
      render: (row) =>
        row.actual_hours !== undefined && row.actual_hours !== null
          ? `${row.actual_hours} hrs`
          : '—',
    },
    {
      key: 'actual_area_acres',
      label: 'Completed Area',
      render: (row) =>
        row.actual_area_acres !== undefined && row.actual_area_acres !== null
          ? `${row.actual_area_acres} acres`
          : '—',
    },
    {
      key: 'confirmation',
      label: 'Confirmation',
      render: (row) => (
        <StatusBadge
          status={row.farmer_confirmed ? 'Confirmed' : row.status || 'Pending'}
          variant={row.farmer_confirmed ? 'success' : undefined}
        />
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) => (
        <Button
          variant={row.farmer_confirmed ? 'outline' : 'primary'}
          size="sm"
          icon={row.farmer_confirmed ? Eye : CheckCircle2}
          onClick={() => {
            setConfirmingJob(row);
            setConfirmNote('');
            setConfirmError('');
          }}
        >
          {row.farmer_confirmed ? 'View' : 'Review & Confirm'}
        </Button>
      ),
    },
  ];

  const confirmationRows = jobs.filter((j) => {
    const s = String(j.status || '').toLowerCase();
    return s === 'completed' || s === 'awaiting confirmation' || j.farmer_confirmed;
  });

  return (
    <div className="page">
      <PageHeader
        title={isFarmer ? 'Work Confirmations' : 'Work Tracking'}
        description={
          isFarmer
            ? 'Review recorded work details and confirm completed jobs.'
            : 'Track assigned operator jobs, meter readings, completed area, photos, and farmer confirmations.'
        }
        actions={
          <Button variant="outline" icon={RefreshCw} onClick={loadJobs} disabled={loading}>
            Refresh
          </Button>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadJobs} />}

      {!isFarmer && (
        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            className={`tab-btn ${activeTab === 'jobs' ? 'active' : ''}`}
            onClick={() => setActiveTab('jobs')}
          >
            Assigned Jobs ({jobs.length})
          </button>
          <button
            type="button"
            role="tab"
            className={`tab-btn ${activeTab === 'confirmations' ? 'active' : ''}`}
            onClick={() => setActiveTab('confirmations')}
          >
            Farmer Confirmations ({confirmationRows.length})
          </button>
        </div>
      )}

      <section className="card">
        {activeTab === 'jobs' && !isFarmer ? (
          <DataTable
            columns={jobColumns}
            rows={jobs}
            loading={loading}
            emptyIcon={Timer}
            emptyTitle="No assigned jobs"
            emptyDescription="Jobs assigned in Scheduling will appear here for operators."
          />
        ) : (
          <DataTable
            columns={confirmationColumns}
            rows={isFarmer ? confirmationRows : confirmationRows}
            loading={loading}
            emptyIcon={CheckCircle2}
            emptyTitle="No work awaiting confirmation"
            emptyDescription="Completed jobs submitted by operators will appear here for farmer confirmation."
          />
        )}
      </section>

      {/* Start Job Modal */}
      <Modal
        isOpen={Boolean(startingJob)}
        title="Start Job"
        subtitle={
          startingJob
            ? `${startingJob.farmer_name || 'Farmer'} · ${startingJob.equipment_name || 'Equipment'}`
            : undefined
        }
        onClose={() => !starting && setStartingJob(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setStartingJob(null)} disabled={starting}>
              Cancel
            </Button>
            <Button type="submit" form="start-job-form" variant="primary" disabled={starting}>
              {starting ? 'Starting...' : 'Start Job'}
            </Button>
          </>
        }
      >
        <form id="start-job-form" onSubmit={handleStartJob} noValidate>
          {startError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={startError} onClose={() => setStartError('')} />
            </div>
          )}
          <InputField
            label="Starting Meter Reading (Hours)"
            name="start_meter_reading"
            type="number"
            min="0"
            step="0.1"
            value={startMeter}
            onChange={(e) => {
              setStartMeter(e.target.value);
              setStartError('');
            }}
            placeholder="e.g. 1240.5"
            required
            disabled={starting}
          />
        </form>
      </Modal>

      {/* Complete Job Modal */}
      <Modal
        isOpen={Boolean(completingJob)}
        title="Submit Work Completion"
        subtitle={
          completingJob
            ? `Starting meter: ${completingJob.start_meter_reading ?? '—'} · ${completingJob.farmer_name || ''}`
            : undefined
        }
        size="lg"
        onClose={() => !completing && setCompletingJob(null)}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCompletingJob(null)}
              disabled={completing}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="complete-job-form"
              variant="primary"
              disabled={completing}
            >
              {completing ? 'Submitting...' : 'Submit Completion'}
            </Button>
          </>
        }
      >
        <form id="complete-job-form" onSubmit={handleCompleteSubmit} noValidate>
          {completeError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={completeError} onClose={() => setCompleteError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Ending Meter Reading (Hours)"
              name="end_meter_reading"
              type="number"
              min="0"
              step="0.1"
              value={completeForm.end_meter_reading}
              onChange={(e) =>
                setCompleteForm((p) => ({ ...p, end_meter_reading: e.target.value }))
              }
              error={completeErrors.end_meter_reading}
              required
              disabled={completing}
            />
            <InputField
              label="Actual Working Hours"
              name="actual_hours"
              type="number"
              min="0.1"
              step="0.1"
              value={completeForm.actual_hours}
              onChange={(e) =>
                setCompleteForm((p) => ({ ...p, actual_hours: e.target.value }))
              }
              error={completeErrors.actual_hours}
              required
              disabled={completing}
            />
            <InputField
              label="Actual Completed Area (Acres)"
              name="actual_area_acres"
              type="number"
              min="0.1"
              step="0.1"
              value={completeForm.actual_area_acres}
              onChange={(e) =>
                setCompleteForm((p) => ({ ...p, actual_area_acres: e.target.value }))
              }
              error={completeErrors.actual_area_acres}
              required
              disabled={completing}
            />
            <div className="form-field">
              <label className="form-label" htmlFor="work-photo-file">
                Upload Completed Field Photo
              </label>
              <input
                id="work-photo-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="form-input"
                disabled={completing}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = async () => {
                    try {
                      const uploaded = await workTrackingApi.uploadPhoto(
                        getId(completingJob),
                        reader.result
                      );
                      setCompleteForm((p) => ({ ...p, photo_url: uploaded.photo_url }));
                    } catch (err) {
                      setCompleteError(err?.message || 'Photo upload failed.');
                    }
                  };
                  reader.readAsDataURL(file);
                }}
              />
              {completeForm.photo_url && (
                <span className="form-helper">Uploaded: {completeForm.photo_url}</span>
              )}
            </div>
            <InputField
              label="Work Notes (Optional)"
              name="notes"
              as="textarea"
              value={completeForm.notes}
              onChange={(e) =>
                setCompleteForm((p) => ({ ...p, notes: e.target.value }))
              }
              placeholder="Field condition or remarks"
              fullWidth
              disabled={completing}
            />
          </div>
        </form>
      </Modal>

      {/* Farmer Confirmation / Detail Modal */}
      <Modal
        isOpen={Boolean(confirmingJob)}
        title="Recorded Job Details"
        subtitle={
          confirmingJob?.farmer_confirmed
            ? 'Confirmed by farmer'
            : 'Review recorded work before confirming'
        }
        onClose={() => !confirming && setConfirmingJob(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmingJob(null)} disabled={confirming}>
              Close
            </Button>
            {confirmingJob &&
              !confirmingJob.farmer_confirmed &&
              String(confirmingJob.status || '').toLowerCase() === 'completed' && (
                <Button
                  variant="primary"
                  icon={CheckCircle2}
                  onClick={handleConfirmJob}
                  disabled={confirming}
                >
                  {confirming ? 'Confirming...' : 'Confirm Work'}
                </Button>
              )}
          </>
        }
      >
        {confirmingJob && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {confirmError && (
              <ErrorBanner message={confirmError} onClose={() => setConfirmError('')} />
            )}
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">Farmer</span>
                <span className="detail-value">
                  {confirmingJob.farmer_name || confirmingJob.farmer?.name || '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Village</span>
                <span className="detail-value">
                  {confirmingJob.village_name || confirmingJob.village?.name || '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Equipment</span>
                <span className="detail-value">
                  {confirmingJob.equipment_name || confirmingJob.equipment?.name || '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Meter Reading</span>
                <span className="detail-value">
                  {confirmingJob.start_meter_reading ?? '—'} → {confirmingJob.end_meter_reading ?? '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Actual Hours</span>
                <span className="detail-value">
                  {confirmingJob.actual_hours ?? '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Completed Area</span>
                <span className="detail-value">
                  {confirmingJob.actual_area_acres ?? '—'} acres
                </span>
              </div>
              {confirmingJob.photo_url && (
                <div className="detail-item detail-item-full">
                  <span className="detail-label">Completed Field Photo</span>
                  <a
                    href={
                      confirmingJob.photo_url.startsWith('/')
                        ? `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}${confirmingJob.photo_url}`
                        : confirmingJob.photo_url
                    }
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--color-primary)', textDecoration: 'underline' }}
                  >
                    View uploaded field photo
                  </a>
                </div>
              )}
            </div>

            {!confirmingJob.farmer_confirmed &&
              String(confirmingJob.status || '').toLowerCase() === 'completed' && (
                <InputField
                  label="Confirmation Note (Optional)"
                  name="confirmNote"
                  as="textarea"
                  value={confirmNote}
                  onChange={(e) => setConfirmNote(e.target.value)}
                  placeholder="Optional remark about the completed work"
                  disabled={confirming}
                />
              )}
          </div>
        )}
      </Modal>
    </div>
  );
}
