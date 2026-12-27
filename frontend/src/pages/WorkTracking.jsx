import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  IndianRupee,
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
import { API_BASE_URL, paymentsApi, workTrackingApi } from '../services/api';

function getId(item) {
  return item?.booking_id ?? item?.id ?? item?._id;
}

export default function WorkTracking() {
  const { role } = useAuth();
  const isFarmer = role === ROLES.FARMER;
  const isOperator = role === ROLES.OPERATOR;

  const [activeTab, setActiveTab] = useState(isFarmer ? 'confirmations' : 'jobs');
  const [jobs, setJobs] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Operator Payment Collection Modal
  const [collectingJob, setCollectingJob] = useState(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    payment_method: 'cash',
    transaction_id: '',
    proof_url: '',
    notes: '',
  });
  const [payError, setPayError] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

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
      const [list, mySubs] = await Promise.all([
        workTrackingApi.list(),
        isOperator || isFarmer ? paymentsApi.mySubmissions().catch(() => []) : Promise.resolve([]),
      ]);
      setJobs(list);
      setSubmissions(mySubs);
    } catch (err) {
      setError(err?.message || 'Failed to load work tracking jobs.');
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [isOperator, isFarmer]);

  useEffect(() => {
    let active = true;
    Promise.all([
      workTrackingApi.list(),
      isOperator || isFarmer ? paymentsApi.mySubmissions().catch(() => []) : Promise.resolve([]),
    ])
      .then(([list, mySubs]) => {
        if (!active) return;
        setJobs(list);
        setSubmissions(mySubs);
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
  }, [isOperator, isFarmer]);

  const getRemainingCollectible = (job) => {
    const bal = Number(job?.invoice_balance ?? 0);
    const pending = Number(job?.invoice_pending_amount ?? 0);
    return Math.max(0, Number((bal - pending).toFixed(2)));
  };

  const openCollectModal = (job) => {
    const remaining = getRemainingCollectible(job);
    setCollectingJob(job);
    setPayForm({
      amount: remaining > 0 ? String(remaining) : '',
      payment_method: 'cash',
      transaction_id: '',
      proof_url: '',
      notes: '',
    });
    setPayError('');
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!collectingJob) return;
    const amt = Number(payForm.amount);
    const maxBal = getRemainingCollectible(collectingJob);
    if (maxBal <= 0) {
      setPayError('A payment covering this invoice is already pending Admin verification.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayError('Enter a valid payment amount greater than ₹0.');
      return;
    }
    if (amt > maxBal) {
      setPayError(`Amount cannot exceed the remaining collectible balance (₹${maxBal.toFixed(2)}).`);
      return;
    }
    setSubmittingPay(true);
    setPayError('');
    try {
      await paymentsApi.submit({
        invoice_id: collectingJob.invoice_id,
        job_id: collectingJob.work_log_id || undefined,
        amount: amt,
        payment_method: payForm.payment_method,
        transaction_id: payForm.transaction_id.trim() || undefined,
        proof_url: payForm.proof_url.trim() || undefined,
        notes: payForm.notes.trim() || undefined,
      });
      setSuccess('Payment submitted for Admin verification. Invoice balance will update after verification.');
      setCollectingJob(null);
      await loadJobs();
      setActiveTab('submissions');
    } catch (err) {
      setPayError(err?.message || 'Failed to submit payment collection.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleStartJob = async (e) => {
    e.preventDefault();
    const val = Number(startMeter);
    const currentMeter = Number(startingJob?.equipment_meter_reading ?? 0);
    if (startMeter === '' || !Number.isFinite(val) || val < 0) {
      setStartError('Enter a valid starting engine meter reading (0 or greater).');
      return;
    }
    if (Number.isFinite(currentMeter) && val < currentMeter) {
      setStartError(
        `Starting reading (${val} hrs) cannot be less than the machine's current meter (${currentMeter} hrs).`
      );
      return;
    }
    setStarting(true);
    setStartError('');
    setSuccess('');
    try {
      await workTrackingApi.startJob(getId(startingJob), {
        start_meter_reading: val,
      });
      setSuccess('Job started with starting engine meter reading recorded.');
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
    const rawStart = completingJob?.start_meter_reading ?? completingJob?.start_meter ?? completingJob?.startMeter;
    const hasStart = rawStart !== undefined && rawStart !== null && rawStart !== '';
    const startReading = hasStart ? Number(rawStart) : 0;
    const endReading = Number(completeForm.end_meter_reading);

    if (
      completeForm.end_meter_reading === '' ||
      !Number.isFinite(endReading) ||
      endReading < 0
    ) {
      errors.end_meter_reading = 'Enter a valid ending engine meter reading.';
    } else if (hasStart && endReading < startReading) {
      errors.end_meter_reading = `Ending reading must be ≥ starting reading (${startReading} hrs).`;
    } else if (hasStart && endReading === startReading) {
      errors.end_meter_reading = `Ending reading must be greater than starting reading (${startReading} hrs) to record working hours.`;
    }

    const calculatedHours =
      hasStart && Number.isFinite(endReading) && endReading > startReading
        ? Number((endReading - startReading).toFixed(2))
        : Number(completeForm.actual_hours);

    if (!Number.isFinite(calculatedHours) || calculatedHours <= 0) {
      errors.actual_hours = 'Actual working hours must be greater than 0 (auto-calculated from meter readings).';
    }
    const bookedAreaRaw = completingJob?.area_acres ?? completingJob?.planned_area_acres;
    const bookedArea =
      bookedAreaRaw !== undefined && bookedAreaRaw !== null && bookedAreaRaw !== ''
        ? Number(bookedAreaRaw)
        : null;
    if (
      completeForm.actual_area_acres === '' ||
      Number(completeForm.actual_area_acres) <= 0
    ) {
      errors.actual_area_acres = 'Enter actual completed area in acres (> 0).';
    } else if (
      bookedArea !== null &&
      Number.isFinite(bookedArea) &&
      Number(completeForm.actual_area_acres) > bookedArea
    ) {
      errors.actual_area_acres = `Completed area cannot exceed the farmer's land area (${bookedArea} acres).`;
    }

    setCompleteErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setCompleting(true);
    setCompleteError('');
    setSuccess('');

    try {
      await workTrackingApi.completeJob(getId(completingJob), {
        end_meter: endReading,
        end_meter_reading: endReading,
        actual_hours: calculatedHours,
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
        const remainingToCollect = getRemainingCollectible(row);
        const hasPendingPay = Number(row.invoice_pending_amount ?? 0) > 0;
        const canCollect =
          isOperator &&
          status === 'completed' &&
          Boolean(row.invoice_id) &&
          remainingToCollect > 0;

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
            {canCollect && (
              <Button
                variant="secondary"
                size="sm"
                icon={IndianRupee}
                onClick={() => openCollectModal(row)}
              >
                Record Payment
              </Button>
            )}
            {isOperator &&
              status === 'completed' &&
              Boolean(row.invoice_id) &&
              remainingToCollect <= 0 &&
              hasPendingPay && (
                <StatusBadge status="Pending Verification" />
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

      <div className="tabs" role="tablist">
        {!isFarmer && (
          <button
            type="button"
            role="tab"
            className={`tab-btn ${activeTab === 'jobs' ? 'active' : ''}`}
            onClick={() => setActiveTab('jobs')}
          >
            Assigned Jobs ({jobs.length})
          </button>
        )}
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'confirmations' ? 'active' : ''}`}
          onClick={() => setActiveTab('confirmations')}
        >
          {isFarmer ? `Work Confirmations (${confirmationRows.length})` : `Farmer Confirmations (${confirmationRows.length})`}
        </button>
        {isFarmer && (
          <button
            type="button"
            role="tab"
            className={`tab-btn ${activeTab === 'invoices' ? 'active' : ''}`}
            onClick={() => setActiveTab('invoices')}
          >
            My Invoices ({jobs.filter((j) => j.invoice_id).length})
          </button>
        )}
        {(isOperator || isFarmer) && (
          <button
            type="button"
            role="tab"
            className={`tab-btn ${activeTab === 'submissions' ? 'active' : ''}`}
            onClick={() => setActiveTab('submissions')}
          >
            {isFarmer ? `My Payments (${submissions.length})` : `My Payment Submissions (${submissions.length})`}
          </button>
        )}
      </div>

      <section className="card">
        {activeTab === 'invoices' && isFarmer ? (
          <DataTable
            columns={[
              { key: 'invoice_number', label: 'Invoice #', render: (r) => <b>{r.invoice_number || `INV-${r.invoice_id}`}</b> },
              { key: 'equipment_name', label: 'Equipment', render: (r) => r.equipment_name || '—' },
              {
                key: 'job_details',
                label: 'Job Details',
                render: (r) =>
                  `${r.actual_hours ? `${r.actual_hours} hrs` : ''}${r.actual_hours && r.actual_area_acres ? ' · ' : ''}${r.actual_area_acres ? `${r.actual_area_acres} ac` : ''}` || '—',
              },
              { key: 'requested_date', label: 'Date', render: (r) => (r.requested_date ? String(r.requested_date).slice(0, 10) : '—') },
              { key: 'invoice_total', label: 'Invoice Total', render: (r) => `₹${Number(r.invoice_total || 0).toFixed(2)}` },
              { key: 'invoice_paid', label: 'Verified Paid', render: (r) => `₹${Number(r.invoice_paid || 0).toFixed(2)}` },
              { key: 'invoice_balance', label: 'Outstanding', render: (r) => <b>₹{Number(r.invoice_balance || 0).toFixed(2)}</b> },
              { key: 'invoice_status', label: 'Status', render: (r) => <StatusBadge status={r.invoice_status || 'unpaid'} /> },
              {
                key: 'actions',
                label: 'Action',
                render: (r) => {
                  const remaining = getRemainingCollectible(r);
                  if (Number(r.invoice_balance || 0) <= 0) return 'Paid';
                  if (remaining <= 0 && Number(r.invoice_pending_amount || 0) > 0) {
                    return <StatusBadge status="Pending Verification" />;
                  }
                  return (
                    <Button variant="primary" size="sm" icon={IndianRupee} onClick={() => openCollectModal(r)}>
                      Submit Cash Payment
                    </Button>
                  );
                },
              },
            ]}
            rows={jobs.filter((j) => j.invoice_id)}
            loading={loading}
            emptyTitle="No invoices yet"
            emptyDescription="Invoices appear here once completed work is confirmed."
          />
        ) : activeTab === 'submissions' && (isOperator || isFarmer) ? (
          <DataTable
            columns={[
              { key: 'receipt_number', label: 'Payment ID', render: (r) => r.receipt_number || `#${r.id}` },
              { key: 'farmer_name', label: 'Farmer', render: (r) => r.farmer_name || '—' },
              { key: 'invoice_number', label: 'Invoice #', render: (r) => r.invoice_number || `INV-${r.invoice_id}` },
              { key: 'amount', label: 'Amount', render: (r) => <b>₹{Number(r.amount || 0).toFixed(2)}</b> },
              { key: 'payment_method', label: 'Method', render: (r) => String(r.payment_method || '').toUpperCase() },
              { key: 'payment_date', label: 'Date', render: (r) => (r.payment_date ? String(r.payment_date).slice(0, 10) : '—') },
              { key: 'transaction_id', label: 'Transaction Ref', render: (r) => r.transaction_id || '—' },
              {
                key: 'verification_status',
                label: 'Status',
                render: (r) => {
                  const st = String(r.verification_status || 'pending_verification').toLowerCase();
                  const lbl =
                    st === 'pending_verification'
                      ? 'Pending Verification'
                      : st === 'rejected'
                      ? 'Rejected'
                      : st === 'reversed'
                      ? 'Reversed'
                      : 'Verified';
                  return <StatusBadge status={lbl} />;
                },
              },
              { key: 'rejection_reason', label: 'Rejection Reason', render: (r) => r.rejection_reason || '—' },
            ]}
            rows={submissions}
            loading={loading}
            emptyTitle="No payment submissions yet"
            emptyDescription="Submit cash collections from completed jobs with an outstanding balance."
          />
        ) : activeTab === 'jobs' && !isFarmer ? (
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
            label="Starting Engine Meter (hrs)"
            name="start_meter_reading"
            type="number"
            min={Number(startingJob?.equipment_meter_reading ?? 0)}
            step="0.1"
            value={startMeter}
            onChange={(e) => {
              setStartMeter(e.target.value);
              setStartError('');
            }}
            helperText={
              startingJob?.equipment_meter_reading !== undefined &&
              startingJob?.equipment_meter_reading !== null
                ? `Engine hour-meter dial on machine (current: ${startingJob.equipment_meter_reading} hrs).`
                : 'Engine hour-meter dial reading on machine.'
            }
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
              label="Ending Engine Meter (hrs)"
              name="end_meter_reading"
              type="number"
              min={
                completingJob?.start_meter_reading ?? completingJob?.start_meter ?? 0
              }
              step="0.1"
              value={completeForm.end_meter_reading}
              onChange={(e) => {
                const val = e.target.value;
                const rawStart =
                  completingJob?.start_meter_reading ?? completingJob?.start_meter ?? 0;
                const startNum = Number(rawStart);
                const endNum = Number(val);
                const autoHrs =
                  val !== '' && Number.isFinite(endNum) && Number.isFinite(startNum) && endNum >= startNum
                    ? String(Number((endNum - startNum).toFixed(2)))
                    : '';
                setCompleteForm((p) => ({
                  ...p,
                  end_meter_reading: val,
                  actual_hours: autoHrs,
                }));
                setCompleteErrors((p) => ({ ...p, end_meter_reading: '', actual_hours: '' }));
              }}
              helperText={`Engine hour-meter dial (must be > ${completingJob?.start_meter_reading ?? completingJob?.start_meter ?? 0} hrs).`}
              error={completeErrors.end_meter_reading}
              required
              disabled={completing}
            />
            <InputField
              label="Actual Working Hours (Auto)"
              name="actual_hours"
              type="number"
              min="0.01"
              step="0.01"
              value={completeForm.actual_hours}
              readOnly
              helperText="Auto-calculated: Ending Meter − Starting Meter"
              error={completeErrors.actual_hours}
              required
              disabled={completing}
            />
            <InputField
              label="Actual Completed Area (Acres)"
              name="actual_area_acres"
              type="number"
              min="0.1"
              max={
                completingJob?.area_acres ?? completingJob?.planned_area_acres ?? undefined
              }
              step="0.1"
              value={completeForm.actual_area_acres}
              onChange={(e) => {
                setCompleteForm((p) => ({ ...p, actual_area_acres: e.target.value }));
                setCompleteErrors((p) => ({ ...p, actual_area_acres: '' }));
              }}
              helperText={
                completingJob?.area_acres ?? completingJob?.planned_area_acres
                  ? `Must be less than or equal to ${completingJob.area_acres ?? completingJob.planned_area_acres} acres.`
                  : undefined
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

      {/* Operator Record Payment Collected Modal */}
      <Modal
        isOpen={Boolean(collectingJob)}
        title="Record Payment Collected"
        subtitle="Submissions remain Pending Verification until Admin approves them."
        onClose={() => !submittingPay && setCollectingJob(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setCollectingJob(null)} disabled={submittingPay}>
              Cancel
            </Button>
            <Button type="submit" form="op-collect-pay-form" variant="primary" disabled={submittingPay}>
              {submittingPay ? 'Submitting...' : 'Submit for Verification'}
            </Button>
          </>
        }
      >
        {collectingJob && (
          <form id="op-collect-pay-form" onSubmit={handleSubmitPayment} noValidate>
            {payError && (
              <div style={{ marginBottom: 14 }}>
                <ErrorBanner message={payError} onClose={() => setPayError('')} />
              </div>
            )}
            <div className="detail-grid" style={{ marginBottom: 16 }}>
              <div className="detail-item">
                <span className="detail-label">Farmer</span>
                <span className="detail-value">{collectingJob.farmer_name || '—'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Equipment</span>
                <span className="detail-value">{collectingJob.equipment_name || '—'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Job / Invoice</span>
                <span className="detail-value">
                  #{collectingJob.work_log_id || collectingJob.booking_id} · {collectingJob.invoice_number || `INV-${collectingJob.invoice_id}`}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Invoice Total</span>
                <span className="detail-value">₹{Number(collectingJob.invoice_total || 0).toFixed(2)}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Verified Paid</span>
                <span className="detail-value">₹{Number(collectingJob.invoice_paid || 0).toFixed(2)}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Remaining Balance</span>
                <span className="detail-value"><b>₹{Number(collectingJob.invoice_balance || 0).toFixed(2)}</b></span>
              </div>
            </div>
            <div className="form-grid">
              <InputField
                label="Payment Amount (₹) *"
                name="op_pay_amount"
                type="number"
                min="0.01"
                step="0.01"
                value={payForm.amount}
                onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
                required
                disabled={submittingPay}
              />
              <InputField
                label="Payment Method"
                name="op_pay_method"
                value="Cash"
                readOnly
                disabled
              />
              <InputField
                label="Reference Note (Optional)"
                name="op_pay_ref"
                value={payForm.transaction_id}
                onChange={(e) => setPayForm((p) => ({ ...p, transaction_id: e.target.value }))}
                fullWidth
                disabled={submittingPay}
              />
              <InputField
                label="Payment Proof URL (Optional)"
                name="op_pay_proof"
                value={payForm.proof_url}
                onChange={(e) => setPayForm((p) => ({ ...p, proof_url: e.target.value }))}
                fullWidth
                disabled={submittingPay}
              />
              <InputField
                label="Notes (Optional)"
                name="op_pay_notes"
                as="textarea"
                value={payForm.notes}
                onChange={(e) => setPayForm((p) => ({ ...p, notes: e.target.value }))}
                fullWidth
                disabled={submittingPay}
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
