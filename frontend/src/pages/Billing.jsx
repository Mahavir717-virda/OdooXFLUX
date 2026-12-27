import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FileText,
  IndianRupee,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DashboardCard from '../components/DashboardCard';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { EQUIPMENT_TYPES } from '../config/bookingOptions';
import {
  billingApi,
  bookingsApi,
  notificationsApi,
  settingsApi,
  villagesApi,
} from '../services/api';
import dhartiLogo from '../assets/dharti-logo.png';
import { downloadInvoiceElementPdf } from '../utils/invoicePdf';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Partially Paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'cancelled', label: 'Cancelled' },
];

function getId(item) {
  return item?.id ?? item?._id;
}

function money(val) {
  if (val === undefined || val === null || val === '') return '—';
  const num = Number(val);
  return Number.isNaN(num) ? '—' : `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(val) {
  if (!val) return '—';
  return String(val).slice(0, 10);
}

export default function Billing() {
  const { role } = useAuth();
  const isStaff = role === ROLES.ADMIN || role === ROLES.MANAGER;
  const isAdmin = role === ROLES.ADMIN;

  const [activeTab, setActiveTab] = useState('invoices');
  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState({
    total_invoices: 0,
    total_value: 0,
    paid_amount: 0,
    outstanding_amount: 0,
    overdue_count: 0,
  });
  const [villages, setVillages] = useState([]);
  const [settings, setSettings] = useState(null);
  const [reminders, setReminders] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [villageFilter, setVillageFilter] = useState('');
  const [equipmentFilter, setEquipmentFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Action busy states
  const [downloadingId, setDownloadingId] = useState(null);
  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [retryingNotifId, setRetryingNotifId] = useState(null);

  // Invoice detail modal
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [detailTab, setDetailTab] = useState('invoice');
  const [detailLoading, setDetailLoading] = useState(false);
  const [signature, setSignature] = useState('');
  const [signatureError, setSignatureError] = useState('');

  // Generate modal
  const [genOpen, setGenOpen] = useState(false);
  const [genTargetId, setGenTargetId] = useState('');
  const [genDueDate, setGenDueDate] = useState('');
  const [genAsDraft, setGenAsDraft] = useState(false);
  const [genNotes, setGenNotes] = useState('');
  const [completedBookings, setCompletedBookings] = useState([]);
  const [genError, setGenError] = useState('');
  const [generating, setGenerating] = useState(false);

  // Edit Draft modal
  const [editingDraft, setEditingDraft] = useState(null);
  const [draftForm, setDraftForm] = useState({
    subtotal_amount: '',
    additional_charges: '',
    deductions_amount: '',
    due_date: '',
    service_description: '',
    notes: '',
  });
  const [draftError, setDraftError] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);

  // Controlled Adjustment modal (Admin only)
  const [adjustingInvoice, setAdjustingInvoice] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    additional_charges: '',
    deductions_amount: '',
    reason: '',
  });
  const [adjustError, setAdjustError] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  // Cancel modal
  const [cancellingInvoice, setCancellingInvoice] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const buildFilterParams = useCallback(() => {
    const params = {};
    if (search.trim()) params.search = search.trim();
    if (statusFilter) params.status = statusFilter;
    if (villageFilter) params.village_id = villageFilter;
    if (equipmentFilter) params.equipment_type = equipmentFilter;
    if (fromDate) params.from_date = fromDate;
    if (toDate) params.to_date = toDate;
    return params;
  }, [search, statusFilter, villageFilter, equipmentFilter, fromDate, toDate]);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = buildFilterParams();
      const [list, sum, remList, notifList, vList, cfg] = await Promise.all([
        billingApi.list(params),
        billingApi.getSummary(params).catch(() => null),
        isStaff ? billingApi.getReminders().catch(() => []) : Promise.resolve([]),
        isStaff ? notificationsApi.list({ limit: 50 }).catch(() => []) : Promise.resolve([]),
        villagesApi.list().catch(() => []),
        isStaff ? settingsApi.get().catch(() => null) : Promise.resolve(null),
      ]);
      setInvoices(list);
      if (sum) {
        setSummary(sum);
      } else {
        const active = list.filter((i) => String(i.status).toLowerCase() !== 'cancelled');
        setSummary({
          total_invoices: list.length,
          total_value: active.reduce((s, r) => s + Number(r.total_amount ?? 0), 0),
          paid_amount: active.reduce((s, r) => s + Number(r.paid_amount ?? 0), 0),
          outstanding_amount: active.reduce((s, r) => s + Number(r.balance_amount ?? 0), 0),
          overdue_count: active.filter((r) => String(r.status).toLowerCase() === 'overdue').length,
        });
      }
      setReminders(remList);
      setNotifications(notifList);
      setVillages(vList);
      if (cfg) setSettings(cfg);
    } catch (err) {
      setError(err?.message || 'Failed to load invoices.');
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams, isStaff]);

  useEffect(() => {
    let active = true;
    const params = buildFilterParams();
    Promise.all([
      billingApi.list(params),
      billingApi.getSummary(params).catch(() => null),
      isStaff ? billingApi.getReminders().catch(() => []) : Promise.resolve([]),
      isStaff ? notificationsApi.list({ limit: 50 }).catch(() => []) : Promise.resolve([]),
      villagesApi.list().catch(() => []),
      isStaff ? settingsApi.get().catch(() => null) : Promise.resolve(null),
    ])
      .then(([list, sum, remList, notifList, vList, cfg]) => {
        if (!active) return;
        setInvoices(list);
        if (sum) setSummary(sum);
        setReminders(remList);
        setNotifications(notifList);
        setVillages(vList);
        if (cfg) setSettings(cfg);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load invoices.');
        setInvoices([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildFilterParams, isStaff]);

  const openDetails = async (invoice, initialTab = 'invoice') => {
    setSelectedInvoice(invoice);
    setDetailTab(initialTab);
    setSignatureError('');
    const id = getId(invoice);
    if (!id) return;
    setDetailLoading(true);
    try {
      const fresh = await billingApi.getById(id);
      if (fresh) setSelectedInvoice(fresh);
    } catch {
      // Keep summary record displayed
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDownloadPdf = async (row) => {
    const id = getId(row);
    const filename = `${row.invoice_number || `INV-${id}`}.pdf`;
    setDownloadingId(id);
    setError('');
    try {
      const sheetEl = document.getElementById('inv-sheet-print');
      if (sheetEl) {
        await downloadInvoiceElementPdf(sheetEl, filename);
      } else {
        await billingApi.downloadPdf(id, filename);
      }
    } catch (err) {
      setError(err?.message || 'Failed to download PDF invoice.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleFinalize = async (row) => {
    setError('');
    setSuccess('');
    try {
      await billingApi.finalize(getId(row));
      setSuccess(`Invoice ${row.invoice_number || `#${getId(row)}`} finalized.`);
      await loadInvoices();
    } catch (err) {
      setError(err?.message || 'Failed to finalize invoice.');
    }
  };

  const openEditDraft = (row) => {
    setEditingDraft(row);
    setDraftError('');
    setDraftForm({
      subtotal_amount: String(row.subtotal_amount ?? row.total_amount ?? 0),
      additional_charges: String(row.additional_charges ?? 0),
      deductions_amount: String(row.deductions_amount ?? 0),
      due_date: row.due_date ? String(row.due_date).slice(0, 10) : '',
      service_description: row.service_description || '',
      notes: row.notes || '',
    });
  };

  const handleSaveDraft = async (e) => {
    e.preventDefault();
    if (!editingDraft) return;
    setSavingDraft(true);
    setDraftError('');
    try {
      await billingApi.updateDraft(getId(editingDraft), {
        subtotal_amount: Number(draftForm.subtotal_amount),
        additional_charges: Number(draftForm.additional_charges),
        deductions_amount: Number(draftForm.deductions_amount),
        due_date: draftForm.due_date || null,
        service_description: draftForm.service_description,
        notes: draftForm.notes,
      });
      setSuccess('Draft invoice updated successfully.');
      setEditingDraft(null);
      await loadInvoices();
    } catch (err) {
      setDraftError(err?.message || 'Failed to update draft invoice.');
    } finally {
      setSavingDraft(false);
    }
  };

  const openAdjustModal = (row) => {
    setAdjustingInvoice(row);
    setAdjustError('');
    setAdjustForm({
      additional_charges: String(row.additional_charges ?? 0),
      deductions_amount: String(row.deductions_amount ?? 0),
      reason: '',
    });
  };

  const handleAdjust = async (e) => {
    e.preventDefault();
    if (!adjustingInvoice) return;
    if (adjustForm.reason.trim().length < 5) {
      setAdjustError('Please enter a reason (at least 5 characters) for the audit trail.');
      return;
    }
    setAdjusting(true);
    setAdjustError('');
    try {
      await billingApi.adjust(getId(adjustingInvoice), {
        additional_charges: Number(adjustForm.additional_charges),
        deductions_amount: Number(adjustForm.deductions_amount),
        reason: adjustForm.reason.trim(),
      });
      setSuccess('Invoice adjustment recorded with audit trail.');
      setAdjustingInvoice(null);
      await loadInvoices();
    } catch (err) {
      setAdjustError(err?.message || 'Failed to adjust invoice.');
    } finally {
      setAdjusting(false);
    }
  };

  const handleCancelInvoice = async (e) => {
    e.preventDefault();
    if (!cancellingInvoice) return;
    if (cancelReason.trim().length < 5) {
      setCancelError('Please provide a cancellation reason (at least 5 characters).');
      return;
    }
    setCancelling(true);
    setCancelError('');
    try {
      await billingApi.cancel(getId(cancellingInvoice), {
        reason: cancelReason.trim(),
      });
      setSuccess(`Invoice ${cancellingInvoice.invoice_number || `#${getId(cancellingInvoice)}`} cancelled.`);
      setCancellingInvoice(null);
      setCancelReason('');
      await loadInvoices();
    } catch (err) {
      setCancelError(err?.message || 'Failed to cancel invoice.');
    } finally {
      setCancelling(false);
    }
  };

  const openGenerateModal = async () => {
    setGenOpen(true);
    setGenError('');
    setGenTargetId('');
    setGenDueDate('');
    setGenAsDraft(false);
    setGenNotes('');
    try {
      const bkList = await bookingsApi.list({ status: 'completed' }).catch(() => []);
      setCompletedBookings(bkList);
    } catch {
      // Keep empty lists if unavailable
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!genTargetId) {
      setGenError('Select a completed booking.');
      return;
    }
    setGenerating(true);
    setGenError('');
    setSuccess('');
    try {
      const payload = {
        ...(genDueDate ? { due_date: genDueDate } : {}),
        ...(genNotes.trim() ? { notes: genNotes.trim() } : {}),
        as_draft: genAsDraft,
      };
      await billingApi.generateFromBooking(genTargetId, payload);
      setSuccess(genAsDraft ? 'Draft invoice created.' : 'Invoice generated successfully.');
      setGenOpen(false);
      await loadInvoices();
    } catch (err) {
      setGenError(err?.message || 'Failed to generate invoice.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSendReminder = async (invoiceId) => {
    setSendingReminderId(invoiceId);
    setError('');
    setSuccess('');
    try {
      const res = await notificationsApi.sendPaymentReminder(invoiceId);
      setSuccess(
        res?.status === 'skipped'
          ? 'Reminder skipped: farmer has not opted in to WhatsApp.'
          : res?.status === 'failed'
          ? `Reminder failed: ${res.error_message || res.error_code || 'Check logs.'}`
          : 'WhatsApp payment reminder processed.'
      );
      await loadInvoices();
    } catch (err) {
      setError(err?.message || 'Failed to send payment reminder.');
    } finally {
      setSendingReminderId(null);
    }
  };

  const handleRetryNotification = async (notifId) => {
    setRetryingNotifId(notifId);
    setError('');
    setSuccess('');
    try {
      const res = await notificationsApi.retry(notifId);
      setSuccess(
        res?.status === 'sent'
          ? 'Notification retried and accepted by WhatsApp API.'
          : `Retry finished with status: ${res?.status || 'failed'}.`
      );
      await loadInvoices();
    } catch (err) {
      setError(err?.message || 'Failed to retry notification.');
    } finally {
      setRetryingNotifId(null);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setVillageFilter('');
    setEquipmentFilter('');
    setFromDate('');
    setToDate('');
  };

  const columns = [
    {
      key: 'invoice_number',
      label: 'Invoice #',
      render: (row) => (
        <b>{row.invoice_number || `INV-${getId(row)}`}</b>
      ),
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'village_name',
      label: 'Village',
      render: (row) => row.village_name || '—',
    },
    {
      key: 'invoice_date',
      label: 'Invoice Date',
      render: (row) => formatDate(row.invoice_date),
    },
    {
      key: 'work_acres',
      label: 'Work (Acres)',
      render: (row) => {
        const done =
          row.actual_area_acres !== null && row.actual_area_acres !== undefined
            ? Number(row.actual_area_acres)
            : null;
        const planned =
          row.planned_area_acres !== null && row.planned_area_acres !== undefined
            ? Number(row.planned_area_acres)
            : null;
        if (done !== null) {
          return (
            <span>
              <b>{done.toFixed(2)} ac</b>
              {planned !== null && Math.abs(planned - done) > 0.005 ? (
                <span style={{ display: 'block', fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                  of {planned.toFixed(2)} ac booked
                </span>
              ) : null}
            </span>
          );
        }
        if (planned !== null) return `${planned.toFixed(2)} ac`;
        return '—';
      },
    },
    {
      key: 'total_amount',
      label: 'Total Amount',
      render: (row) => money(row.total_amount ?? row.total),
    },
    {
      key: 'paid_amount',
      label: 'Paid Amount',
      render: (row) => money(row.paid_amount ?? row.amount_paid ?? 0),
    },
    {
      key: 'balance',
      label: 'Balance',
      render: (row) => {
        const balance =
          row.balance_amount ??
          Number(row.total_amount ?? 0) - Number(row.paid_amount ?? 0);
        return <b>{money(balance)}</b>;
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'unpaid'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const id = getId(row);
        const st = String(row.status || '').toLowerCase();
        const isDraft = st === 'draft';
        const isCancelled = st === 'cancelled';
        const hasBalance = Number(row.balance_amount ?? 0) > 0;
        const canCancel = isStaff && !isCancelled && Number(row.paid_amount ?? 0) === 0;

        return (
          <div className="row-actions">
            <Button variant="outline" size="sm" icon={Eye} onClick={() => openDetails(row)}>
              View
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon={Download}
              disabled={downloadingId === id}
              onClick={() => {
                openDetails(row, 'invoice');
                setSignatureError('Please add an authorized signature before downloading the PDF.');
                setTimeout(() => document.getElementById('inv-signature-input')?.focus(), 100);
              }}
              title="Download PDF"
            >
              PDF
            </Button>
            {isStaff && isDraft && (
              <>
                <Button variant="outline" size="sm" icon={Pencil} onClick={() => openEditDraft(row)}>
                  Edit
                </Button>
                <Button variant="secondary" size="sm" icon={FileCheck2} onClick={() => handleFinalize(row)}>
                  Finalize
                </Button>
              </>
            )}
            {isAdmin && !isDraft && !isCancelled && (
              <Button
                variant="outline"
                size="sm"
                icon={SlidersHorizontal}
                onClick={() => openAdjustModal(row)}
                title="Controlled Adjustment"
              >
                Adjust
              </Button>
            )}
            {isStaff && !isDraft && !isCancelled && hasBalance && (
              <Button
                variant="outline"
                size="sm"
                icon={Send}
                disabled={sendingReminderId === id}
                onClick={() => handleSendReminder(id)}
                title="Send Payment Reminder"
              >
                Remind
              </Button>
            )}
            {canCancel && (
              <Button
                variant="outline"
                size="sm"
                icon={Ban}
                onClick={() => {
                  setCancellingInvoice(row);
                  setCancelReason('');
                  setCancelError('');
                }}
                title="Cancel Invoice"
              >
                Cancel
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const jobItems = Array.isArray(selectedInvoice?.line_items)
    ? selectedInvoice.line_items
    : [];
  const paymentHistory = Array.isArray(selectedInvoice?.payments)
    ? selectedInvoice.payments
    : [];
  const auditLogs = Array.isArray(selectedInvoice?.audit_logs)
    ? selectedInvoice.audit_logs
    : [];

  return (
    <div className="page">
      <PageHeader
        title="Invoices"
        description="Manage farming rental invoices, GST-exempt billing, PDF downloads, payment sync, and audit trails."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadInvoices} disabled={loading}>
              Refresh
            </Button>
            {isStaff && (
              <Button variant="primary" icon={Plus} onClick={openGenerateModal}>
                Generate Invoice
              </Button>
            )}
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadInvoices} />}

      {/* 5 Summary KPI Cards */}
      <div className="stats-grid kpis-gradient" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
        <DashboardCard
          title="Total Invoices"
          value={summary.total_invoices ?? 0}
          helper="All generated invoices"
          icon={FileText}
        />
        <DashboardCard
          title="Total Invoice Value"
          value={money(summary.total_value ?? 0)}
          helper="Excludes cancelled"
          icon={IndianRupee}
        />
        <DashboardCard
          title="Paid Amount"
          value={money(summary.paid_amount ?? 0)}
          helper="Payments & deposits applied"
          icon={CheckCircle2}
        />
        <DashboardCard
          title="Outstanding Amount"
          value={money(summary.outstanding_amount ?? 0)}
          helper="Remaining unpaid balance"
          icon={CreditCard}
        />
        <DashboardCard
          title="Overdue Invoices"
          value={summary.overdue_count ?? 0}
          helper="Past due date with balance"
          icon={AlertTriangle}
        />
      </div>

      {isStaff && (
        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            className={`tab-btn ${activeTab === 'invoices' ? 'active' : ''}`}
            onClick={() => setActiveTab('invoices')}
          >
            Invoices ({invoices.length})
          </button>
          <button
            type="button"
            role="tab"
            className={`tab-btn ${activeTab === 'reminders' ? 'active' : ''}`}
            onClick={() => setActiveTab('reminders')}
          >
            Payment Reminders ({reminders.length})
          </button>
        </div>
      )}

      {activeTab === 'invoices' ? (
        <section className="card">
          <div className="card-header">
            <div className="filter-bar" style={{ width: '100%' }}>
              <InputField
                name="searchInvoice"
                placeholder="Search invoice # or farmer..."
                className="filter-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <InputField
                name="statusFilter"
                as="select"
                placeholder="All Statuses"
                options={STATUS_OPTIONS}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              />
              <InputField
                name="villageFilter"
                as="select"
                placeholder="All Villages"
                options={villages.map((v) => ({ value: String(getId(v)), label: v.name }))}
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
              {(search || statusFilter || villageFilter || equipmentFilter || fromDate || toDate) && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear
                </Button>
              )}
            </div>
          </div>
          <DataTable
            columns={columns}
            rows={invoices}
            loading={loading}
            emptyIcon={FileText}
            emptyTitle="No invoices found"
            emptyDescription="Invoices are automatically generated when completed jobs are confirmed."
          />
        </section>
      ) : (
        <>
          <section className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Pending Payment Reminders</h3>
                <p className="card-subtitle">
                  Unpaid, partially paid, and overdue invoices ordered by due date
                </p>
              </div>
            </div>
            <DataTable
              columns={[
                { key: 'invoice_number', label: 'Invoice #', render: (r) => r.invoice_number || `#${r.id}` },
                { key: 'farmer_name', label: 'Farmer', render: (r) => r.farmer_name || '—' },
                { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
                { key: 'due_date', label: 'Due Date', render: (r) => formatDate(r.due_date) },
                { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status || 'unpaid'} /> },
                { key: 'balance_amount', label: 'Balance Due', render: (r) => money(r.balance_amount) },
                {
                  key: 'action',
                  label: 'Action',
                  render: (r) => (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={sendingReminderId === r.id}
                      onClick={() => handleSendReminder(r.id)}
                    >
                      {sendingReminderId === r.id ? 'Sending...' : 'Send WhatsApp'}
                    </Button>
                  ),
                },
              ]}
              rows={reminders}
              loading={loading}
              emptyIcon={FileText}
              emptyTitle="No pending reminders"
              emptyDescription="All invoices are fully paid."
            />
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">WhatsApp Notification Status</h3>
                <p className="card-subtitle">Delivery states, failures, and retries</p>
              </div>
            </div>
            <DataTable
              columns={[
                { key: 'event_type', label: 'Event', render: (r) => String(r.event_type || '').replace(/_/g, ' ') },
                { key: 'farmer_name', label: 'Farmer', render: (r) => r.farmer_name || '—' },
                { key: 'recipient_phone', label: 'Phone', render: (r) => r.recipient_phone || '—' },
                { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status || 'pending'} /> },
                {
                  key: 'error_message',
                  label: 'Details',
                  render: (r) => r.error_message || r.message_text || '—',
                },
                {
                  key: 'retry',
                  label: 'Action',
                  render: (r) =>
                    r.status === 'failed' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={retryingNotifId === r.id}
                        onClick={() => handleRetryNotification(r.id)}
                      >
                        {retryingNotifId === r.id ? 'Retrying...' : 'Retry'}
                      </Button>
                    ) : (
                      '—'
                    ),
                },
              ]}
              rows={notifications}
              loading={loading}
              emptyIcon={FileText}
              emptyTitle="No notifications logged yet"
            />
          </section>
        </>
      )}

      {/* Invoice Details / Print / Payment History / Audit Trail Modal */}
      <Modal
        isOpen={Boolean(selectedInvoice)}
        title={
          selectedInvoice
            ? `Invoice ${selectedInvoice.invoice_number || `INV-${getId(selectedInvoice)}`}`
            : 'Invoice Details'
        }
        subtitle={
          detailLoading
            ? 'Refreshing latest invoice balance...'
            : `${settings?.business_name || 'Dharti Agri Rentals'} — Billing Statement`
        }
        size="lg"
        onClose={() => {
          setSelectedInvoice(null);
          setSignatureError('');
        }}
        footer={
          <>
            {selectedInvoice && (
              <Button
                variant="outline"
                icon={Download}
                disabled={downloadingId === getId(selectedInvoice)}
                onClick={() => {
                  if (!signature.trim()) {
                    setDetailTab('invoice');
                    setSignatureError('Please add an authorized signature before downloading the PDF.');
                    setTimeout(() => document.getElementById('inv-signature-input')?.focus(), 50);
                    return;
                  }
                  setSignatureError('');
                  handleDownloadPdf(selectedInvoice);
                }}
              >
                Download PDF
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() => {
                setSelectedInvoice(null);
                setSignatureError('');
              }}
            >
              Close
            </Button>
          </>
        }
      >
        {selectedInvoice && (
          <div>
            <div className="tabs no-print" style={{ marginBottom: 14 }}>
              <button
                type="button"
                className={`tab-btn ${detailTab === 'invoice' ? 'active' : ''}`}
                onClick={() => setDetailTab('invoice')}
              >
                Invoice
              </button>
              <button
                type="button"
                className={`tab-btn ${detailTab === 'payments' ? 'active' : ''}`}
                onClick={() => setDetailTab('payments')}
              >
                Payment History ({paymentHistory.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${detailTab === 'audit' ? 'active' : ''}`}
                onClick={() => setDetailTab('audit')}
              >
                Audit Trail ({auditLogs.length})
              </button>
            </div>

            {detailTab === 'invoice' && (() => {
              const invNumber =
                selectedInvoice.invoice_number || `INV-${getId(selectedInvoice)}`;
              const totalAmount = Number(selectedInvoice.total_amount ?? 0);
              const subtotalAmount = Number(selectedInvoice.subtotal_amount ?? totalAmount);
              const additionalCharges = Number(selectedInvoice.additional_charges ?? 0);
              const deductionsAmount = Number(selectedInvoice.deductions_amount ?? 0);
              const paidAmount = Number(selectedInvoice.paid_amount ?? 0);
              const balanceAmount = Number(
                selectedInvoice.balance_amount ?? totalAmount - paidAmount
              );
              const eqName =
                selectedInvoice.equipment_name || selectedInvoice.equipment_type || '—';

              return (
                <div id="inv-sheet-print" className="inv-sheet">
                  <div className="inv-head">
                    <div className="inv-brand">
                      <img src={dhartiLogo} alt="Dharti Agri Rentals" className="inv-logo" />
                      <div>
                        <h2 className="inv-brand-name">
                          {settings?.business_name || 'Dharti Agri Rentals'}
                        </h2>
                        <p className="inv-brand-sub">
                          Agricultural Equipment Rental &amp; Services
                          {settings?.contact_phone ? ` · ${settings.contact_phone}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="inv-title-block">
                      <div className="inv-doc-label">INVOICE</div>
                      <div className="inv-doc-no">{invNumber}</div>
                      <div className="inv-status-wrap">
                        <StatusBadge status={selectedInvoice.status || 'unpaid'} />
                      </div>
                    </div>
                  </div>

                  <div className="inv-meta-grid">
                    <div className="inv-box">
                      <div className="inv-box-title">Bill To</div>
                      <div className="inv-box-main">{selectedInvoice.farmer_name || '—'}</div>
                      <div className="inv-box-sub">
                        Village: {selectedInvoice.village_name || '—'}
                      </div>
                      <div className="inv-box-sub">
                        Phone: {selectedInvoice.farmer_phone || '—'}
                      </div>
                    </div>

                    <div className="inv-box">
                      <div className="inv-box-title">Invoice &amp; Job Details</div>
                      <div className="inv-kv">
                        <span>Invoice Date</span>
                        <b>{formatDate(selectedInvoice.invoice_date)}</b>
                      </div>
                      <div className="inv-kv">
                        <span>Due Date</span>
                        <b>{formatDate(selectedInvoice.due_date)}</b>
                      </div>
                      <div className="inv-kv">
                        <span>Booking / Job</span>
                        <b>
                          {selectedInvoice.booking_id
                            ? `#${selectedInvoice.booking_id}${selectedInvoice.job_id ? ` / Job #${selectedInvoice.job_id}` : ''}`
                            : selectedInvoice.tool_rental_id
                            ? `Tool Rental #${selectedInvoice.tool_rental_id}`
                            : '—'}
                        </b>
                      </div>
                    </div>
                  </div>

                  <div className="inv-metrics">
                    <div className="inv-metric">
                      <span>Equipment</span>
                      <b>{eqName}</b>
                    </div>
                    <div className="inv-metric">
                      <span>Operator</span>
                      <b>{selectedInvoice.operator_name || 'Not Applicable'}</b>
                    </div>
                    <div className="inv-metric">
                      <span>Work Done (Acres / Hrs)</span>
                      <b>
                        {(() => {
                          const parts = [];
                          const doneArea =
                            selectedInvoice.actual_area_acres !== null &&
                            selectedInvoice.actual_area_acres !== undefined
                              ? Number(selectedInvoice.actual_area_acres)
                              : null;
                          const plannedArea =
                            selectedInvoice.planned_area_acres !== null &&
                            selectedInvoice.planned_area_acres !== undefined
                              ? Number(selectedInvoice.planned_area_acres)
                              : null;
                          if (doneArea !== null) {
                            parts.push(
                              plannedArea !== null && Math.abs(plannedArea - doneArea) > 0.005
                                ? `${doneArea.toFixed(2)} / ${plannedArea.toFixed(2)} acres`
                                : `${doneArea.toFixed(2)} acres`
                            );
                          } else if (plannedArea !== null) {
                            parts.push(`${plannedArea.toFixed(2)} acres`);
                          }
                          if (
                            selectedInvoice.actual_hours !== null &&
                            selectedInvoice.actual_hours !== undefined
                          ) {
                            parts.push(`${Number(selectedInvoice.actual_hours).toFixed(2)} hrs`);
                          }
                          return parts.length > 0 ? parts.join(' · ') : '—';
                        })()}
                      </b>
                    </div>
                  </div>

                  <div className="inv-table-wrap">
                    <table className="inv-table">
                      <thead>
                        <tr>
                          <th style={{ width: 40 }}>#</th>
                          <th>Service / Description</th>
                          <th className="num">Qty</th>
                          <th>Unit</th>
                          <th className="num">Rate</th>
                          <th className="num">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {jobItems.length > 0 ? (
                          jobItems.map((item, idx) => (
                            <tr key={item.id ?? idx}>
                              <td>{idx + 1}</td>
                              <td>{item.description || `Job ${idx + 1}`}</td>
                              <td className="num">{item.quantity ?? '—'}</td>
                              <td>{item.unit || '—'}</td>
                              <td className="num">{money(item.unit_rate ?? item.rate)}</td>
                              <td className="num"><b>{money(item.amount ?? item.subtotal)}</b></td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td>1</td>
                            <td>{selectedInvoice.service_description || `${eqName} Rental Service`}</td>
                            <td className="num">1</td>
                            <td>{selectedInvoice.rental_unit || 'unit'}</td>
                            <td className="num">{money(subtotalAmount)}</td>
                            <td className="num"><b>{money(subtotalAmount)}</b></td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="inv-bottom-grid">
                    <div className="inv-notes">
                      <div className="inv-box-title">GST &amp; Payment Information</div>
                      <p style={{ marginBottom: 8 }}>
                        {settings?.gst_exempt_note ||
                          'GST is not charged: agricultural machine hire for farming services is GST-exempt.'}
                      </p>
                      <p>
                        {settings?.payment_instructions ||
                          'Pay via Cash at the Dharti Agri Rentals office. Quote invoice number as reference.'}
                      </p>
                      {selectedInvoice.cancelled_reason && (
                        <p style={{ color: '#c2553f', marginTop: 8 }}>
                          <b>Cancelled:</b> {selectedInvoice.cancelled_reason}
                        </p>
                      )}
                    </div>

                    <div className="inv-totals">
                      <div className="inv-total-row">
                        <span>Subtotal</span>
                        <span>{money(subtotalAmount)}</span>
                      </div>
                      <div className="inv-total-row">
                        <span>Additional Charges</span>
                        <span>{money(additionalCharges)}</span>
                      </div>
                      <div className="inv-total-row">
                        <span>Deductions</span>
                        <span>− {money(deductionsAmount)}</span>
                      </div>
                      <div className="inv-total-row">
                        <span>GST / Tax (Exempt)</span>
                        <span>{money(0)}</span>
                      </div>
                      <div className="inv-total-row grand">
                        <span>Total Amount</span>
                        <span>{money(totalAmount)}</span>
                      </div>
                      <div className="inv-total-row paid">
                        <span>Amount Paid</span>
                        <span>{money(paidAmount)}</span>
                      </div>
                      <div className={`inv-total-row balance ${balanceAmount <= 0 ? 'settled' : ''}`}>
                        <span>Balance Due</span>
                        <span>{money(balanceAmount)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="inv-footer">
                    <div className="inv-sign-note">
                      Computer-generated invoice from {settings?.business_name || 'Dharti Agri Rentals'}.
                    </div>
                    <div className="inv-sign-box">
                      <input
                        id="inv-signature-input"
                        type="text"
                        className={`inv-sign-input ${signatureError ? 'error' : ''}`}
                        value={signature}
                        onChange={(e) => {
                          setSignature(e.target.value);
                          if (signatureError) setSignatureError('');
                        }}
                        placeholder="Type signature here"
                        aria-label="Authorized Signature"
                        aria-invalid={Boolean(signatureError)}
                      />
                      <div className={`inv-sign-line ${signatureError ? 'error' : ''}`} />
                      <span>Authorized Signature</span>
                      {signatureError && (
                        <div className="inv-sign-error" role="alert">
                          {signatureError}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {detailTab === 'payments' && (
              <DataTable
                columns={[
                  { key: 'payment_date', label: 'Date', render: (r) => formatDate(r.payment_date) },
                  { key: 'payment_method', label: 'Method', render: (r) => String(r.payment_method || '').toUpperCase() },
                  { key: 'transaction_id', label: 'Reference', render: (r) => r.transaction_id || '—' },
                  { key: 'amount', label: 'Amount', render: (r) => <b>{money(r.amount)}</b> },
                ]}
                rows={paymentHistory}
                emptyIcon={CreditCard}
                emptyTitle="No payments recorded yet"
                emptyDescription="Payments recorded against this invoice will appear here automatically."
              />
            )}

            {detailTab === 'audit' && (
              <DataTable
                columns={[
                  { key: 'created_at', label: 'Date', render: (r) => formatDate(r.created_at) },
                  { key: 'action', label: 'Action', render: (r) => String(r.action || '').replace(/_/g, ' ') },
                  { key: 'performed_by_name', label: 'By', render: (r) => r.performed_by_name || 'System' },
                  { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
                  {
                    key: 'total',
                    label: 'Total Change',
                    render: (r) =>
                      r.old_total != null || r.new_total != null
                        ? `${money(r.old_total)} → ${money(r.new_total)}`
                        : '—',
                  },
                ]}
                rows={auditLogs}
                emptyIcon={FileText}
                emptyTitle="No audit history yet"
              />
            )}
          </div>
        )}
      </Modal>

      {/* Generate Invoice Modal */}
      <Modal
        isOpen={genOpen}
        title="Generate Invoice"
        subtitle="Create a GST-exempt invoice from a completed booking or returned tool rental."
        onClose={() => !generating && setGenOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setGenOpen(false)} disabled={generating}>
              Cancel
            </Button>
            <Button type="submit" form="generate-invoice-form" variant="primary" disabled={generating}>
              {generating ? 'Generating...' : genAsDraft ? 'Save as Draft' : 'Generate Invoice'}
            </Button>
          </>
        }
      >
        <form id="generate-invoice-form" onSubmit={handleGenerate} noValidate>
          {genError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={genError} onClose={() => setGenError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Completed Booking"
              name="genTargetId"
              as="select"
              placeholder="Select completed booking"
              options={completedBookings.map((b) => ({
                value: String(getId(b)),
                label: `#${getId(b)} — ${b.farmer_name || 'Farmer'} (${b.equipment_type || ''})`,
              }))}
              value={genTargetId}
              onChange={(e) => setGenTargetId(e.target.value)}
              required
              fullWidth
              disabled={generating}
            />
            <InputField
              label="Due Date (Optional)"
              name="genDueDate"
              type="date"
              value={genDueDate}
              onChange={(e) => setGenDueDate(e.target.value)}
              disabled={generating}
              fullWidth
            />
            <InputField
              label="Notes (Optional)"
              name="genNotes"
              as="textarea"
              value={genNotes}
              onChange={(e) => setGenNotes(e.target.value)}
              fullWidth
              disabled={generating}
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, gridColumn: '1 / -1', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={genAsDraft}
                onChange={(e) => setGenAsDraft(e.target.checked)}
                disabled={generating}
              />
              <span>Create as Draft (review before finalizing)</span>
            </label>
          </div>
        </form>
      </Modal>

      {/* Edit Draft Invoice Modal */}
      <Modal
        isOpen={Boolean(editingDraft)}
        title={`Edit Draft ${editingDraft?.invoice_number || ''}`}
        subtitle="Only draft invoices can be edited directly."
        onClose={() => !savingDraft && setEditingDraft(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditingDraft(null)} disabled={savingDraft}>
              Cancel
            </Button>
            <Button type="submit" form="edit-draft-form" variant="primary" disabled={savingDraft}>
              {savingDraft ? 'Saving...' : 'Save Draft'}
            </Button>
          </>
        }
      >
        <form id="edit-draft-form" onSubmit={handleSaveDraft} noValidate>
          {draftError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={draftError} onClose={() => setDraftError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Subtotal (₹)"
              name="subtotal_amount"
              type="number"
              min="0"
              step="0.01"
              value={draftForm.subtotal_amount}
              onChange={(e) => setDraftForm((p) => ({ ...p, subtotal_amount: e.target.value }))}
              disabled={savingDraft}
            />
            <InputField
              label="Additional Charges (₹)"
              name="additional_charges"
              type="number"
              min="0"
              step="0.01"
              value={draftForm.additional_charges}
              onChange={(e) => setDraftForm((p) => ({ ...p, additional_charges: e.target.value }))}
              disabled={savingDraft}
            />
            <InputField
              label="Deductions (₹)"
              name="deductions_amount"
              type="number"
              min="0"
              step="0.01"
              value={draftForm.deductions_amount}
              onChange={(e) => setDraftForm((p) => ({ ...p, deductions_amount: e.target.value }))}
              disabled={savingDraft}
            />
            <InputField
              label="Due Date"
              name="due_date"
              type="date"
              value={draftForm.due_date}
              onChange={(e) => setDraftForm((p) => ({ ...p, due_date: e.target.value }))}
              disabled={savingDraft}
            />
            <InputField
              label="Service Description"
              name="service_description"
              value={draftForm.service_description}
              onChange={(e) => setDraftForm((p) => ({ ...p, service_description: e.target.value }))}
              fullWidth
              disabled={savingDraft}
            />
            <InputField
              label="Notes"
              name="draft_notes"
              as="textarea"
              value={draftForm.notes}
              onChange={(e) => setDraftForm((p) => ({ ...p, notes: e.target.value }))}
              fullWidth
              disabled={savingDraft}
            />
          </div>
        </form>
      </Modal>

      {/* Controlled Adjustment Modal (Admin only) */}
      <Modal
        isOpen={Boolean(adjustingInvoice)}
        title={`Adjust Invoice ${adjustingInvoice?.invoice_number || ''}`}
        subtitle="Controlled adjustment recorded permanently in the invoice audit trail."
        onClose={() => !adjusting && setAdjustingInvoice(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setAdjustingInvoice(null)} disabled={adjusting}>
              Cancel
            </Button>
            <Button type="submit" form="adjust-invoice-form" variant="primary" disabled={adjusting}>
              {adjusting ? 'Applying...' : 'Apply Adjustment'}
            </Button>
          </>
        }
      >
        <form id="adjust-invoice-form" onSubmit={handleAdjust} noValidate>
          {adjustError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={adjustError} onClose={() => setAdjustError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Additional Charges (₹)"
              name="adj_additional"
              type="number"
              min="0"
              step="0.01"
              value={adjustForm.additional_charges}
              onChange={(e) => setAdjustForm((p) => ({ ...p, additional_charges: e.target.value }))}
              disabled={adjusting}
            />
            <InputField
              label="Deductions (₹)"
              name="adj_deductions"
              type="number"
              min="0"
              step="0.01"
              value={adjustForm.deductions_amount}
              onChange={(e) => setAdjustForm((p) => ({ ...p, deductions_amount: e.target.value }))}
              disabled={adjusting}
            />
            <InputField
              label="Adjustment Reason *"
              name="adj_reason"
              as="textarea"
              placeholder="Explain why this finalized invoice is being adjusted..."
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm((p) => ({ ...p, reason: e.target.value }))}
              required
              fullWidth
              disabled={adjusting}
            />
          </div>
        </form>
      </Modal>

      {/* Cancel Invoice Modal */}
      <Modal
        isOpen={Boolean(cancellingInvoice)}
        title={`Cancel Invoice ${cancellingInvoice?.invoice_number || ''}`}
        subtitle="Cancellation is logged in the audit trail and cannot be undone."
        onClose={() => !cancelling && setCancellingInvoice(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setCancellingInvoice(null)} disabled={cancelling}>
              Keep Invoice
            </Button>
            <Button type="submit" form="cancel-invoice-form" variant="primary" disabled={cancelling}>
              {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </>
        }
      >
        <form id="cancel-invoice-form" onSubmit={handleCancelInvoice} noValidate>
          {cancelError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={cancelError} onClose={() => setCancelError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Cancellation Reason *"
              name="cancel_reason"
              as="textarea"
              placeholder="Enter reason for cancelling this invoice..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              required
              fullWidth
              disabled={cancelling}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
