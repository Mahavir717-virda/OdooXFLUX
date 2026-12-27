import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  CreditCard,
  Download,
  Eye,
  Pencil,
  PhoneCall,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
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
import { billingApi, farmersApi, paymentsApi, villagesApi, voiceCallApi } from '../services/api';
import { downloadInvoiceElementPdf } from '../utils/invoicePdf';
import dhartiLogo from '../assets/dharti-logo.png';

function getId(item) {
  return item?.id ?? item?._id;
}

function money(val) {
  const num = Number(val ?? 0);
  return Number.isNaN(num)
    ? '₹0.00'
    : `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(val) {
  if (!val) return '—';
  return String(val).slice(0, 10);
}

const EMPTY_FORM = {
  farmer_key: '',
  invoice_id: '',
  amount: '',
  payment_method: 'cash',
  transaction_reference: '',
  payment_date: '',
  notes: '',
};

export default function Payments() {
  const { role } = useAuth();
  const isAdmin = role === ROLES.ADMIN;
  const isStaff = role === ROLES.ADMIN || role === ROLES.MANAGER;

  const [activeTab, setActiveTab] = useState('history');
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [dues, setDues] = useState([]);
  const [reminderLogs, setReminderLogs] = useState([]);
  const [villages, setVillages] = useState([]);

  // Filters
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [villageFilter, setVillageFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Record Payment modal
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [callingFarmerId, setCallingFarmerId] = useState(null);

  // Payment detail & receipt modal
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [downloadingReceipt, setDownloadingReceipt] = useState(false);

  // Reversal modal (Admin only)
  const [reversingPayment, setReversingPayment] = useState(null);
  const [reversalReason, setReversalReason] = useState('');
  const [reversalError, setReversalError] = useState('');
  const [reversing, setReversing] = useState(false);

  const [rejectingPayment, setRejectingPayment] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // Farmer history modal
  const [farmerModal, setFarmerModal] = useState(null);
  const [farmerPayments, setFarmerPayments] = useState([]);

  // Edit Farmer Details modal (Admin only — never modifies financial records)
  const [editingFarmer, setEditingFarmer] = useState(null);
  const [farmerForm, setFarmerForm] = useState({
    name: '',
    phone: '',
    email: '',
    village_id: '',
    address: '',
  });
  const [farmerFormError, setFarmerFormError] = useState('');
  const [savingFarmer, setSavingFarmer] = useState(false);

  const buildFilterParams = useCallback(() => {
    const params = {};
    if (search.trim()) params.search = search.trim();
    if (methodFilter) params.payment_method = methodFilter;
    if (statusFilter) params.verification_status = statusFilter;
    if (dateFilter) params.payment_date = dateFilter;
    if (villageFilter) params.village_id = villageFilter;
    return params;
  }, [search, methodFilter, statusFilter, dateFilter, villageFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = buildFilterParams();
      const [payList, invList, dueList, remList, vList] = await Promise.all([
        paymentsApi.list(params),
        billingApi.list().catch(() => []),
        paymentsApi.getOutstandingDues().catch(() => []),
        paymentsApi.getReminderHistory().catch(() => []),
        villagesApi.list().catch(() => []),
      ]);
      setPayments(payList);
      setInvoices(invList);
      setDues(dueList);
      setReminderLogs(remList);
      setVillages(vList);
    } catch (err) {
      setError(err?.message || 'Failed to load payment records.');
      setPayments([]);
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams]);

  useEffect(() => {
    let active = true;
    const params = buildFilterParams();
    Promise.all([
      paymentsApi.list(params),
      billingApi.list().catch(() => []),
      paymentsApi.getOutstandingDues().catch(() => []),
      paymentsApi.getReminderHistory().catch(() => []),
      villagesApi.list().catch(() => []),
    ])
      .then(([payList, invList, dueList, remList, vList]) => {
        if (!active) return;
        setPayments(payList);
        setInvoices(invList);
        setDues(dueList);
        setReminderLogs(remList);
        setVillages(vList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load payment records.');
        setPayments([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildFilterParams]);

  // Open invoices grouped for 2-step Farmer -> Invoice workflow
  const openInvoices = useMemo(
    () =>
      invoices.filter((inv) => {
        const s = String(inv.status || '').toLowerCase();
        const bal =
          Number(inv.balance_amount ?? Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0));
        return s !== 'paid' && s !== 'cancelled' && s !== 'draft' && bal > 0;
      }),
    [invoices]
  );

  const farmerOptions = useMemo(() => {
    const map = new Map();
    openInvoices.forEach((inv) => {
      const name = inv.farmer_name || 'Farmer';
      const key = String(inv.farmer_id ?? name);
      if (!map.has(key)) {
        map.set(key, { value: key, label: name });
      }
    });
    return Array.from(map.values());
  }, [openInvoices]);

  const farmerInvoices = useMemo(() => {
    if (!form.farmer_key) return [];
    return openInvoices.filter(
      (inv) => String(inv.farmer_id ?? inv.farmer_name ?? 'Farmer') === form.farmer_key
    );
  }, [openInvoices, form.farmer_key]);

  const selectedFormInvoice = useMemo(
    () => openInvoices.find((inv) => String(getId(inv)) === String(form.invoice_id)) || null,
    [openInvoices, form.invoice_id]
  );

  const minPaymentDate = useMemo(() => {
    const raw = selectedFormInvoice?.requested_date;
    return raw ? String(raw).slice(0, 10) : '';
  }, [selectedFormInvoice]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.farmer_key) errors.farmer_key = 'Select a farmer.';
    if (!form.invoice_id) errors.invoice_id = 'Select an invoice.';
    const maxBalance = Number(
      selectedFormInvoice?.balance_amount ??
        Number(selectedFormInvoice?.total_amount ?? 0) -
          Number(selectedFormInvoice?.paid_amount ?? 0)
    );
    const amt = Number(form.amount);
    if (form.amount === '' || !Number.isFinite(amt) || amt <= 0) {
      errors.amount = 'Enter a payment amount greater than 0.';
    } else if (selectedFormInvoice && amt > maxBalance) {
      errors.amount = `Amount cannot exceed remaining balance (${money(maxBalance)}).`;
    }
    if (!form.payment_date) {
      errors.payment_date = 'Select payment date.';
    } else if (minPaymentDate && form.payment_date < minPaymentDate) {
      errors.payment_date = `Payment date must be on or after the requested date (${minPaymentDate}).`;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');
    try {
      const idempotencyKey = `pay-${form.invoice_id}-${amt}-${form.payment_date}-${Date.now()}`;
      await paymentsApi.create({
        invoice_id: form.invoice_id,
        amount: amt,
        payment_method: 'cash',
        transaction_reference: form.transaction_reference.trim() || undefined,
        payment_date: form.payment_date,
        notes: form.notes.trim() || undefined,
        idempotency_key: idempotencyKey,
      });
      setSuccess('Cash payment recorded and invoice balance updated.');
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const openDetails = (row) => {
    setSelectedPayment(row);
    setNoteText(row.notes || '');
  };

  const handleVerify = async (row) => {
    setError('');
    setSuccess('');
    try {
      const updated = await paymentsApi.verify(getId(row));
      setSuccess(`Payment ${row.receipt_number || `#${getId(row)}`} verified.`);
      if (selectedPayment && getId(selectedPayment) === getId(row)) {
        setSelectedPayment(updated);
      }
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to verify payment.');
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedPayment) return;
    setSavingNote(true);
    setError('');
    try {
      const updated = await paymentsApi.updateNotes(getId(selectedPayment), noteText);
      setSelectedPayment(updated);
      setSuccess('Payment notes updated.');
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to update notes.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectingPayment) return;
    if (rejectReason.trim().length < 5) {
      setRejectError('Provide a rejection reason (at least 5 characters).');
      return;
    }
    setRejecting(true);
    setRejectError('');
    try {
      await paymentsApi.reject(getId(rejectingPayment), rejectReason.trim());
      setSuccess('Pending payment rejected. Invoice balance remains unchanged.');
      setRejectingPayment(null);
      setRejectReason('');
      if (selectedPayment && getId(selectedPayment) === getId(rejectingPayment)) {
        setSelectedPayment(null);
      }
      await loadData();
    } catch (err) {
      setRejectError(err?.message || 'Failed to reject payment.');
    } finally {
      setRejecting(false);
    }
  };

  const handleReverse = async (e) => {
    e.preventDefault();
    if (!reversingPayment) return;
    if (reversalReason.trim().length < 5) {
      setReversalError('Provide a reversal reason (at least 5 characters).');
      return;
    }
    setReversing(true);
    setReversalError('');
    try {
      await paymentsApi.reverse(getId(reversingPayment), reversalReason.trim());
      setSuccess('Payment reversed and invoice balance restored.');
      setReversingPayment(null);
      setReversalReason('');
      if (selectedPayment && getId(selectedPayment) === getId(reversingPayment)) {
        setSelectedPayment(null);
      }
      await loadData();
    } catch (err) {
      setReversalError(err?.message || 'Failed to reverse payment.');
    } finally {
      setReversing(false);
    }
  };

  const handleDownloadReceipt = async () => {
    if (!selectedPayment) return;
    setDownloadingReceipt(true);
    try {
      const el = document.getElementById('rcp-sheet-print');
      await downloadInvoiceElementPdf(
        el,
        `${selectedPayment.receipt_number || `RCP-${getId(selectedPayment)}`}.pdf`
      );
    } catch (err) {
      setError(err?.message || 'Failed to download receipt PDF.');
    } finally {
      setDownloadingReceipt(false);
    }
  };

  const handleCopyReminder = async (row) => {
    const farmer = row.farmer_name || row.name || 'Farmer';
    const amount = money(row.outstanding_amount ?? row.total_due);
    const msg = `Namaste ${farmer}, gentle reminder from Dharti Agri Rentals: your pending balance is ${amount}. Please pay via Cash. Thank you!`;
    try {
      await navigator.clipboard.writeText(msg);
      const matchingInv = openInvoices.find(
        (i) =>
          String(i.farmer_id) === String(row.farmer_id) ||
          i.farmer_name === farmer
      );
      if (matchingInv && row.farmer_id) {
        await paymentsApi.logReminder({
          invoice_id: getId(matchingInv),
          farmer_id: row.farmer_id,
          channel: 'copy_share',
          delivery_status: 'copied',
          message_text: msg,
        }).catch(() => null);
      }
      setSuccess(`Reminder message copied for ${farmer}. Paste it in WhatsApp or SMS to share.`);
      await loadData();
    } catch {
      setError('Could not copy reminder message to clipboard.');
    }
  };

  const handleAiReminderCall = async (row) => {
    const farmer = row.farmer_name || row.name || 'Farmer';
    const matchingInv = openInvoices.find(
      (i) =>
        String(i.farmer_id) === String(row.farmer_id) ||
        i.farmer_name === farmer
    );
    const payload = row.farmer_id
      ? { farmer_id: row.farmer_id }
      : matchingInv
        ? { invoice_id: getId(matchingInv) }
        : null;
    if (!payload) {
      setError('No unpaid invoice found to call about.');
      return;
    }
    const callKey = row.farmer_id || getId(matchingInv);
    setCallingFarmerId(callKey);
    setError('');
    setSuccess('');
    try {
      const res = await voiceCallApi.callPaymentReminder(payload);
      setSuccess(
        `AI payment reminder call started to ${farmer} (${res?.to || row.phone || ''}) for ${money(res?.balance_amount ?? row.outstanding_amount)}.`
      );
      await loadData();
    } catch (err) {
      setError(err?.message || 'Failed to initiate AI payment reminder call.');
    } finally {
      setCallingFarmerId(null);
    }
  };

  const openFarmerHistory = async (row) => {
    setFarmerModal(row);
    try {
      const hist = row.farmer_id
        ? await paymentsApi.listByFarmer(row.farmer_id)
        : payments.filter((p) => p.farmer_name === (row.farmer_name || row.name));
      setFarmerPayments(hist);
    } catch {
      setFarmerPayments([]);
    }
  };

  const openEditFarmer = async (row) => {
    setFarmerFormError('');
    const targetName = row.farmer_name || row.name || '';
    const targetId = row.farmer_id;
    let profile = null;
    try {
      if (targetId) {
        profile = await farmersApi.getById(targetId);
      }
      if (!profile) {
        const list = await farmersApi.list();
        profile = list.find(
          (f) =>
            (targetId && String(f.id) === String(targetId)) ||
            String(f.name || '').toLowerCase() === targetName.toLowerCase()
        );
      }
    } catch {
      profile = null;
    }

    if (!profile && !targetId) {
      setError('Could not find farmer profile to edit.');
      return;
    }

    setEditingFarmer(profile || { id: targetId, name: targetName });
    setFarmerForm({
      name: profile?.name || targetName,
      phone: profile?.phone || row.farmer_phone || row.phone || '',
      email: profile?.email || '',
      village_id: profile?.village_id ? String(profile.village_id) : row.village_id ? String(row.village_id) : '',
      address: profile?.address || '',
    });
  };

  const handleSaveFarmerDetails = async (e) => {
    e.preventDefault();
    if (!editingFarmer?.id) return;
    if (farmerForm.name.trim().length < 2) {
      setFarmerFormError('Farmer name is required (minimum 2 characters).');
      return;
    }
    const cleanPhone = farmerForm.phone.trim().replace(/\D/g, '');
    if (cleanPhone && !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setFarmerFormError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (
      farmerForm.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(farmerForm.email.trim())
    ) {
      setFarmerFormError('Enter a valid email address.');
      return;
    }
    setSavingFarmer(true);
    setFarmerFormError('');
    try {
      const updated = await farmersApi.update(editingFarmer.id, {
        name: farmerForm.name.trim(),
        phone: farmerForm.phone.trim(),
        email: farmerForm.email.trim() || undefined,
        village_id: farmerForm.village_id || null,
        address: farmerForm.address.trim() || null,
      });
      setSuccess(
        `Farmer details updated for ${updated?.name || farmerForm.name.trim()}. Previous payment history remains unchanged.`
      );
      if (selectedPayment && String(selectedPayment.farmer_id) === String(editingFarmer.id)) {
        setSelectedPayment((prev) => ({
          ...prev,
          farmer_name: updated?.name || farmerForm.name.trim(),
          farmer_phone: updated?.phone || farmerForm.phone.trim(),
          village_name: updated?.village_name || prev.village_name,
        }));
      }
      setEditingFarmer(null);
      await loadData();
    } catch (err) {
      setFarmerFormError(err?.message || 'Failed to update farmer details.');
    } finally {
      setSavingFarmer(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setMethodFilter('');
    setStatusFilter('');
    setDateFilter('');
    setVillageFilter('');
  };

  const paymentColumns = [
    {
      key: 'receipt',
      label: 'Payment ID',
      render: (row) => <b>{row.receipt_number || `RCP-${getId(row)}`}</b>,
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || '—',
    },
    {
      key: 'invoice',
      label: 'Invoice #',
      render: (row) => row.invoice_number || `INV-${row.invoice_id}`,
    },
    {
      key: 'work_acres',
      label: 'Work (Acres)',
      render: (row) => {
        const done =
          row.actual_area_acres !== null && row.actual_area_acres !== undefined
            ? Number(row.actual_area_acres)
            : row.charged_unit === 'acre' &&
              row.charged_quantity !== null &&
              row.charged_quantity !== undefined
            ? Number(row.charged_quantity)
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
      key: 'payment_date',
      label: 'Date',
      render: (row) => formatDate(row.payment_date),
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (row) => <b>{money(row.amount)}</b>,
    },
    {
      key: 'payment_method',
      label: 'Method',
      render: (row) => String(row.payment_method || '—').toUpperCase(),
    },
    {
      key: 'reference',
      label: 'Reference',
      render: (row) => row.transaction_reference || row.transaction_id || '—',
    },
    {
      key: 'recorded_by',
      label: 'Source / Collected By',
      render: (row) => {
        const src = String(row.source || 'admin').replace(/^./, (c) => c.toUpperCase());
        const who = row.operator_name || row.recorded_by_name || 'Admin';
        return (
          <span>
            <b>{src}</b> · {who}
          </span>
        );
      },
    },
    {
      key: 'verification_status',
      label: 'Verification',
      render: (row) => {
        const st = String(row.verification_status || 'verified').toLowerCase();
        const label =
          st === 'pending_verification'
            ? 'Pending Verification'
            : st === 'rejected'
            ? 'Rejected'
            : st === 'reversed'
            ? 'Reversed'
            : 'Verified';
        return <StatusBadge status={label} />;
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => {
        const st = String(row.verification_status || 'verified').toLowerCase();
        return (
          <div className="row-actions">
            <Button variant="outline" size="sm" icon={Eye} onClick={() => openDetails(row)}>
              View
            </Button>
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                icon={Pencil}
                onClick={() => openEditFarmer(row)}
                title="Edit Farmer Details"
              >
                Edit
              </Button>
            )}
            {isAdmin && st === 'pending_verification' && (
              <Button variant="secondary" size="sm" icon={ShieldCheck} onClick={() => handleVerify(row)}>
                Verify
              </Button>
            )}
            {isAdmin && st === 'pending_verification' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setRejectingPayment(row);
                  setRejectReason('');
                  setRejectError('');
                }}
              >
                Reject
              </Button>
            )}
            {isAdmin && st === 'verified' && (
              <Button
                variant="outline"
                size="sm"
                icon={RotateCcw}
                onClick={() => {
                  setReversingPayment(row);
                  setReversalReason('');
                  setReversalError('');
                }}
              >
                Reverse
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const dueColumns = [
    { key: 'farmer', label: 'Farmer', render: (r) => <b>{r.farmer_name || r.name || '—'}</b> },
    { key: 'village', label: 'Village', render: (r) => r.village_name || '—' },
    { key: 'total_invoiced', label: 'Total Invoiced', render: (r) => money(r.total_invoiced ?? r.outstanding_amount) },
    { key: 'total_paid', label: 'Total Paid', render: (r) => money(r.total_paid ?? 0) },
    { key: 'outstanding_amount', label: 'Balance', render: (r) => <b>{money(r.outstanding_amount ?? r.total_due)}</b> },
    { key: 'oldest', label: 'Oldest Pending', render: (r) => formatDate(r.oldest_pending_invoice) },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.payment_status || 'unpaid'} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="row-actions">
          <Button variant="outline" size="sm" icon={Eye} onClick={() => openFarmerHistory(r)}>
            History
          </Button>
          {isAdmin && (
            <Button variant="outline" size="sm" icon={Pencil} onClick={() => openEditFarmer(r)}>
              Edit Farmer Details
            </Button>
          )}
          <Button variant="outline" size="sm" icon={Copy} onClick={() => handleCopyReminder(r)}>
            Copy Reminder
          </Button>
          {isStaff && (
            <Button
              variant="primary"
              size="sm"
              icon={PhoneCall}
              disabled={callingFarmerId === (r.farmer_id || getId(r))}
              onClick={() => handleAiReminderCall(r)}
            >
              {callingFarmerId === (r.farmer_id || getId(r)) ? 'Calling...' : 'AI Call'}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Payments"
        description="Record Cash collections, verify submissions, issue receipts, and track outstanding dues."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadData} disabled={loading}>
              Refresh
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => {
                setForm({
                  ...EMPTY_FORM,
                  payment_date: new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Asia/Kolkata',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                  }).format(new Date()),
                });
                setFieldErrors({});
                setFormError('');
                setFormOpen(true);
              }}
            >
              Record Payment
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      <div className="tabs" role="tablist">
        <button type="button" className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
          Payment History ({payments.length})
        </button>
        <button type="button" className={`tab-btn ${activeTab === 'dues' ? 'active' : ''}`} onClick={() => setActiveTab('dues')}>
          Farmer Outstanding Dues ({dues.length})
        </button>
        <button type="button" className={`tab-btn ${activeTab === 'reminders' ? 'active' : ''}`} onClick={() => setActiveTab('reminders')}>
          Reminder History ({reminderLogs.length})
        </button>
      </div>

      {activeTab === 'history' && (
        <section className="card">
          <div className="card-header">
            <div className="filter-bar" style={{ width: '100%' }}>
              <InputField
                name="searchPay"
                placeholder="Search farmer, receipt #, invoice #, or UTR..."
                className="filter-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <InputField
                name="methodFilter"
                as="select"
                placeholder="All Methods"
                options={[
                  { value: 'cash', label: 'Cash' },
                ]}
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
              />
              <InputField
                name="verifyFilter"
                as="select"
                placeholder="All Statuses"
                options={[
                  { value: 'verified', label: 'Verified' },
                  { value: 'pending_verification', label: 'Pending Verification' },
                  { value: 'reversed', label: 'Reversed' },
                ]}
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
                name="dateFilter"
                type="date"
                aria-label="Payment date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />
              {(search || methodFilter || statusFilter || villageFilter || dateFilter) && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear
                </Button>
              )}
            </div>
          </div>
          <DataTable
            columns={paymentColumns}
            rows={payments}
            loading={loading}
            emptyIcon={CreditCard}
            emptyTitle="No payment records"
            emptyDescription="Record cash payments to see transaction history here."
          />
        </section>
      )}

      {activeTab === 'dues' && (
        <section className="card">
          <DataTable
            columns={dueColumns}
            rows={dues}
            loading={loading}
            emptyIcon={CreditCard}
            emptyTitle="No outstanding farmer dues"
            emptyDescription="All finalized invoices are fully settled."
          />
        </section>
      )}

      {activeTab === 'reminders' && (
        <section className="card">
          <DataTable
            columns={[
              { key: 'created_at', label: 'Date', render: (r) => formatDate(r.created_at) },
              { key: 'farmer_name', label: 'Farmer', render: (r) => r.farmer_name || '—' },
              { key: 'invoice_number', label: 'Invoice #', render: (r) => r.invoice_number || `#${r.invoice_id}` },
              { key: 'channel', label: 'Channel', render: (r) => String(r.channel || '').replace(/_/g, ' ').toUpperCase() },
              { key: 'delivery_status', label: 'Status', render: (r) => <StatusBadge status={r.delivery_status || 'copied'} /> },
              { key: 'message_text', label: 'Message', render: (r) => r.message_text || '—' },
            ]}
            rows={reminderLogs}
            loading={loading}
            emptyIcon={CreditCard}
            emptyTitle="No reminder history yet"
          />
        </section>
      )}

      {/* 2-Step Record Payment Modal */}
      <Modal
        isOpen={formOpen}
        title="Record Payment"
        subtitle="Select farmer, choose open invoice, and confirm Cash payment."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="payment-form" variant="primary" disabled={submitting}>
              {submitting ? 'Recording...' : 'Confirm Payment'}
            </Button>
          </>
        }
      >
        <form id="payment-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="1. Select Farmer *"
              name="farmer_key"
              as="select"
              placeholder="Choose farmer with pending dues"
              options={farmerOptions}
              value={form.farmer_key}
              onChange={(e) =>
                setForm((p) => ({ ...p, farmer_key: e.target.value, invoice_id: '', amount: '' }))
              }
              error={fieldErrors.farmer_key}
              fullWidth
              disabled={submitting}
            />
            <InputField
              label="2. Select Open Invoice *"
              name="invoice_id"
              as="select"
              placeholder={form.farmer_key ? 'Choose invoice' : 'Select farmer first'}
              options={farmerInvoices.map((inv) => ({
                value: String(getId(inv)),
                label: `${inv.invoice_number || `INV-${getId(inv)}`} — Balance: ${money(inv.balance_amount ?? Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0))}`,
              }))}
              value={form.invoice_id}
              onChange={(e) => {
                const inv = farmerInvoices.find((i) => String(getId(i)) === e.target.value);
                const bal = inv
                  ? Number(inv.balance_amount ?? Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0))
                  : '';
                const reqDate = inv?.requested_date ? String(inv.requested_date).slice(0, 10) : '';
                setForm((p) => ({
                  ...p,
                  invoice_id: e.target.value,
                  amount: bal ? String(bal) : '',
                  payment_date:
                    reqDate && (!p.payment_date || p.payment_date < reqDate)
                      ? reqDate
                      : p.payment_date,
                }));
                setFieldErrors((p) => ({ ...p, invoice_id: '', payment_date: '' }));
              }}
              error={fieldErrors.invoice_id}
              fullWidth
              disabled={submitting || !form.farmer_key}
            />

            {selectedFormInvoice && (
              <div className="inv-metrics" style={{ gridColumn: '1 / -1' }}>
                <div className="inv-metric">
                  <span>Invoice Total</span>
                  <b>{money(selectedFormInvoice.total_amount)}</b>
                </div>
                {(() => {
                  const done =
                    selectedFormInvoice.actual_area_acres !== null &&
                    selectedFormInvoice.actual_area_acres !== undefined
                      ? Number(selectedFormInvoice.actual_area_acres)
                      : null;
                  const planned =
                    selectedFormInvoice.planned_area_acres !== null &&
                    selectedFormInvoice.planned_area_acres !== undefined
                      ? Number(selectedFormInvoice.planned_area_acres)
                      : null;
                  if (done === null && planned === null) return null;
                  return (
                    <div className="inv-metric">
                      <span>Work Done (Acres)</span>
                      <b>
                        {done !== null
                          ? planned !== null && Math.abs(planned - done) > 0.005
                            ? `${done.toFixed(2)} / ${planned.toFixed(2)} ac`
                            : `${done.toFixed(2)} ac`
                          : `${planned.toFixed(2)} ac`}
                      </b>
                    </div>
                  );
                })()}
                <div className="inv-metric">
                  <span>Previously Paid</span>
                  <b>{money(selectedFormInvoice.paid_amount ?? 0)}</b>
                </div>
                <div className="inv-metric">
                  <span>Remaining Balance</span>
                  <b>
                    {money(
                      selectedFormInvoice.balance_amount ??
                        Number(selectedFormInvoice.total_amount ?? 0) -
                          Number(selectedFormInvoice.paid_amount ?? 0)
                    )}
                  </b>
                </div>
              </div>
            )}

            <InputField
              label="Payment Method"
              name="payment_method"
              value="Cash (Verified on receipt)"
              readOnly
              disabled
            />
            <InputField
              label="Payment Amount (₹) *"
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
              error={fieldErrors.amount}
              disabled={submitting}
            />
            <InputField
              label="Reference Note (Optional)"
              name="transaction_reference"
              value={form.transaction_reference}
              onChange={(e) => setForm((p) => ({ ...p, transaction_reference: e.target.value }))}
              error={fieldErrors.transaction_reference}
              placeholder="Optional receipt note"
              disabled={submitting}
            />
            <InputField
              label="Payment Date *"
              name="payment_date"
              type="date"
              min={minPaymentDate || undefined}
              value={form.payment_date}
              onChange={(e) => {
                setForm((p) => ({ ...p, payment_date: e.target.value }));
                setFieldErrors((p) => ({ ...p, payment_date: '' }));
              }}
              helperText={
                minPaymentDate
                  ? `Must be on or after requested date (${minPaymentDate}).`
                  : undefined
              }
              error={fieldErrors.payment_date}
              disabled={submitting}
            />
            <InputField
              label="Notes (Optional)"
              name="notes"
              as="textarea"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              fullWidth
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>

      {/* Payment Details & Receipt Modal */}
      <Modal
        isOpen={Boolean(selectedPayment)}
        title={`Payment Receipt ${selectedPayment?.receipt_number || ''}`}
        subtitle="Official receipt record — recorded amounts cannot be silently edited or deleted."
        size="lg"
        onClose={() => setSelectedPayment(null)}
        footer={
          <>
            <Button
              variant="outline"
              icon={Download}
              disabled={downloadingReceipt}
              onClick={handleDownloadReceipt}
            >
              {downloadingReceipt ? 'Generating...' : 'Download Receipt PDF'}
            </Button>
            {isAdmin &&
              selectedPayment &&
              String(selectedPayment.verification_status).toLowerCase() === 'pending_verification' && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setRejectingPayment(selectedPayment);
                      setRejectReason('');
                      setRejectError('');
                    }}
                  >
                    Reject
                  </Button>
                  <Button
                    variant="secondary"
                    icon={ShieldCheck}
                    onClick={() => handleVerify(selectedPayment)}
                  >
                    Verify Payment
                  </Button>
                </>
              )}
            {isAdmin &&
              selectedPayment &&
              String(selectedPayment.verification_status).toLowerCase() === 'verified' && (
                <Button
                  variant="outline"
                  icon={RotateCcw}
                  onClick={() => {
                    setReversingPayment(selectedPayment);
                    setReversalReason('');
                    setReversalError('');
                  }}
                >
                  Reverse
                </Button>
              )}
            <Button variant="primary" onClick={() => setSelectedPayment(null)}>
              Close
            </Button>
          </>
        }
      >
        {selectedPayment && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div id="rcp-sheet-print" className="inv-sheet">
              <div className="inv-head">
                <div className="inv-brand">
                  <img src={dhartiLogo} alt="Dharti Agri Rentals" className="inv-logo" />
                  <div>
                    <h2 className="inv-brand-name">Dharti Agri Rentals</h2>
                    <p className="inv-brand-sub">Official Payment Receipt</p>
                  </div>
                </div>
                <div className="inv-title-block">
                  <div className="inv-doc-label">RECEIPT</div>
                  <div className="inv-doc-no">
                    {selectedPayment.receipt_number || `RCP-${getId(selectedPayment)}`}
                  </div>
                  <div className="inv-status-wrap">
                    <StatusBadge
                      status={
                        String(selectedPayment.verification_status).toLowerCase() ===
                        'pending_verification'
                          ? 'Pending Verification'
                          : String(selectedPayment.verification_status || 'verified')
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="inv-meta-grid">
                <div className="inv-box">
                  <div className="inv-box-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Received From</span>
                    {isAdmin && (
                      <button
                        type="button"
                        className="no-print"
                        onClick={() => openEditFarmer(selectedPayment)}
                        style={{
                          background: 'none',
                          border: 0,
                          color: '#1f5c39',
                          fontWeight: 700,
                          fontSize: 12,
                          cursor: 'pointer',
                        }}
                      >
                        Edit Farmer Details
                      </button>
                    )}
                  </div>
                  <div className="inv-box-main">{selectedPayment.farmer_name || '—'}</div>
                  <div className="inv-box-sub">
                    Village: {selectedPayment.village_name || '—'}
                  </div>
                </div>
                <div className="inv-box">
                  <div className="inv-box-title">Transaction Details</div>
                  <div className="inv-kv">
                    <span>Payment ID</span>
                    <b>#{getId(selectedPayment)}</b>
                  </div>
                  <div className="inv-kv">
                    <span>Invoice #</span>
                    <b>{selectedPayment.invoice_number || `INV-${selectedPayment.invoice_id}`}</b>
                  </div>
                  <div className="inv-kv">
                    <span>Equipment</span>
                    <b>{selectedPayment.equipment_name || '—'}</b>
                  </div>
                  {(() => {
                    const unit = String(selectedPayment.charged_unit || '').toLowerCase();
                    const qty =
                      selectedPayment.charged_quantity !== null &&
                      selectedPayment.charged_quantity !== undefined
                        ? Number(selectedPayment.charged_quantity)
                        : null;
                    const rate =
                      selectedPayment.charged_unit_rate !== null &&
                      selectedPayment.charged_unit_rate !== undefined
                        ? Number(selectedPayment.charged_unit_rate)
                        : null;
                    const planned =
                      selectedPayment.planned_area_acres !== null &&
                      selectedPayment.planned_area_acres !== undefined
                        ? Number(selectedPayment.planned_area_acres)
                        : null;
                    const area =
                      selectedPayment.actual_area_acres ?? selectedPayment.planned_area_acres ?? null;
                    const subtotal =
                      selectedPayment.charged_subtotal !== null &&
                      selectedPayment.charged_subtotal !== undefined
                        ? Number(selectedPayment.charged_subtotal)
                        : qty !== null && rate !== null
                        ? qty * rate
                        : null;

                    return (
                      <>
                        {unit === 'acre' && qty !== null ? (
                          <div className="inv-kv">
                            <span>Land Area Charged</span>
                            <b>
                              {qty.toFixed(2)} acres
                              {planned !== null && Math.abs(planned - qty) > 0.005
                                ? ` (of ${planned.toFixed(2)} booked)`
                                : ''}
                            </b>
                          </div>
                        ) : area !== null ? (
                          <div className="inv-kv">
                            <span>Land Area</span>
                            <b>{Number(area).toFixed(2)} acres</b>
                          </div>
                        ) : null}
                        {unit === 'hour' && qty !== null && (
                          <div className="inv-kv">
                            <span>Hours Charged</span>
                            <b>{qty.toFixed(2)} hrs</b>
                          </div>
                        )}
                        {unit === 'day' && qty !== null && (
                          <div className="inv-kv">
                            <span>Days Charged</span>
                            <b>
                              {qty} {qty === 1 ? 'day' : 'days'}
                            </b>
                          </div>
                        )}
                        {rate !== null && unit && (
                          <div className="inv-kv">
                            <span>Rate</span>
                            <b>
                              {money(rate)} / {unit}
                            </b>
                          </div>
                        )}
                        {qty !== null && rate !== null && unit && subtotal !== null && (
                          <div className="inv-kv">
                            <span>Calculation</span>
                            <b>
                              {qty.toFixed(2)} {unit} × {money(rate)} = {money(subtotal)}
                            </b>
                          </div>
                        )}
                        {selectedPayment.invoice_total !== null &&
                          selectedPayment.invoice_total !== undefined && (
                            <div className="inv-kv">
                              <span>Invoice Total</span>
                              <b>{money(selectedPayment.invoice_total)}</b>
                            </div>
                          )}
                      </>
                    );
                  })()}
                  <div className="inv-kv">
                    <span>Method</span>
                    <b>{String(selectedPayment.payment_method || '').toUpperCase()}</b>
                  </div>
                  <div className="inv-kv">
                    <span>UTR / Ref</span>
                    <b>{selectedPayment.transaction_reference || selectedPayment.transaction_id || '—'}</b>
                  </div>
                  <div className="inv-kv">
                    <span>Payment Date</span>
                    <b>{formatDate(selectedPayment.payment_date)}</b>
                  </div>
                  <div className="inv-kv">
                    <span>Collection Source</span>
                    <b>{String(selectedPayment.source || 'admin').replace(/^./, (c) => c.toUpperCase())}</b>
                  </div>
                  <div className="inv-kv">
                    <span>Collected By</span>
                    <b>{selectedPayment.operator_name || selectedPayment.recorded_by_name || 'Admin'}</b>
                  </div>
                  {selectedPayment.verified_by_name && (
                    <div className="inv-kv">
                      <span>Verified By</span>
                      <b>
                        {selectedPayment.verified_by_name}
                        {selectedPayment.verified_at ? ` (${String(selectedPayment.verified_at).replace('T', ' ').slice(0, 16)})` : ''}
                      </b>
                    </div>
                  )}
                  {selectedPayment.proof_url && (
                    <div className="inv-kv no-print">
                      <span>Proof</span>
                      <a
                        href={selectedPayment.proof_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: '#1f5c39', fontWeight: 700, textDecoration: 'underline' }}
                      >
                        View Proof
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="inv-totals">
                <div
                  className={`inv-total-row ${
                    selectedPayment.is_reversed ? 'balance' : 'grand'
                  }`}
                >
                  <span>{selectedPayment.is_reversed ? 'Reversed Amount' : 'Amount Received'}</span>
                  <span>{money(selectedPayment.amount)}</span>
                </div>
              </div>

              {selectedPayment.verification_status === 'rejected' && selectedPayment.rejection_reason && (
                <div className="inv-notes" style={{ color: '#a4442f' }}>
                  <b>Rejection Reason:</b> {selectedPayment.rejection_reason}
                  <br />
                  <small>
                    Rejected by: {selectedPayment.rejected_by_name || 'Admin'}
                    {selectedPayment.rejected_at ? ` on ${String(selectedPayment.rejected_at).replace('T', ' ').slice(0, 16)}` : ''}
                  </small>
                </div>
              )}

              {selectedPayment.reversal_reason && (
                <div className="inv-notes" style={{ color: '#c2553f' }}>
                  <b>Reversal Reason:</b> {selectedPayment.reversal_reason}
                  <br />
                  <small>
                    Reversed by: {selectedPayment.reversed_by_name || 'Admin'}
                    {selectedPayment.reversed_at ? ` on ${String(selectedPayment.reversed_at).replace('T', ' ').slice(0, 16)}` : ''}
                  </small>
                </div>
              )}
            </div>

            <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <InputField
                label="Payment Notes"
                name="detail_notes"
                as="textarea"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                disabled={savingNote}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button variant="outline" size="sm" onClick={handleSaveNotes} disabled={savingNote}>
                  {savingNote ? 'Saving...' : 'Save Notes'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Reject Pending Payment Modal (Admin only) */}
      <Modal
        isOpen={Boolean(rejectingPayment)}
        title={`Reject Pending Payment ${rejectingPayment?.receipt_number || ''}`}
        subtitle="Rejecting keeps the transaction in history without changing the invoice balance."
        onClose={() => !rejecting && setRejectingPayment(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectingPayment(null)} disabled={rejecting}>
              Cancel
            </Button>
            <Button type="submit" form="reject-form" variant="primary" disabled={rejecting}>
              {rejecting ? 'Rejecting...' : 'Confirm Reject'}
            </Button>
          </>
        }
      >
        <form id="reject-form" onSubmit={handleReject} noValidate>
          {rejectError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={rejectError} onClose={() => setRejectError('')} />
            </div>
          )}
          <InputField
            label="Rejection Reason *"
            name="rejection_reason"
            as="textarea"
            placeholder="Explain why this pending submission is being rejected..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            required
            fullWidth
            disabled={rejecting}
          />
        </form>
      </Modal>

      {/* Controlled Reversal Modal (Admin only) */}
      <Modal
        isOpen={Boolean(reversingPayment)}
        title={`Reverse Payment ${reversingPayment?.receipt_number || ''}`}
        subtitle="Reversal restores the invoice balance and keeps a permanent audit trail."
        onClose={() => !reversing && setReversingPayment(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setReversingPayment(null)} disabled={reversing}>
              Cancel
            </Button>
            <Button type="submit" form="reverse-form" variant="primary" disabled={reversing}>
              {reversing ? 'Reversing...' : 'Confirm Reversal'}
            </Button>
          </>
        }
      >
        <form id="reverse-form" onSubmit={handleReverse} noValidate>
          {reversalError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={reversalError} onClose={() => setReversalError('')} />
            </div>
          )}
          <InputField
            label="Reversal Reason *"
            name="reversal_reason"
            as="textarea"
            placeholder="Explain why this payment is being reversed..."
            value={reversalReason}
            onChange={(e) => setReversalReason(e.target.value)}
            required
            fullWidth
            disabled={reversing}
          />
        </form>
      </Modal>

      {/* Farmer Payment History Modal */}
      <Modal
        isOpen={Boolean(farmerModal)}
        title={`Payment History — ${farmerModal?.farmer_name || farmerModal?.name || 'Farmer'}`}
        size="lg"
        onClose={() => setFarmerModal(null)}
        footer={
          <Button variant="primary" onClick={() => setFarmerModal(null)}>
            Close
          </Button>
        }
      >
        <DataTable
          columns={[
            { key: 'receipt_number', label: 'Receipt #', render: (r) => r.receipt_number || `RCP-${getId(r)}` },
            { key: 'invoice_number', label: 'Invoice #', render: (r) => r.invoice_number || `INV-${r.invoice_id}` },
            { key: 'payment_date', label: 'Date', render: (r) => formatDate(r.payment_date) },
            { key: 'payment_method', label: 'Method', render: (r) => String(r.payment_method || '').toUpperCase() },
            { key: 'amount', label: 'Amount', render: (r) => <b>{money(r.amount)}</b> },
            { key: 'verification_status', label: 'Status', render: (r) => <StatusBadge status={r.verification_status || 'verified'} /> },
          ]}
          rows={farmerPayments}
          emptyIcon={CreditCard}
          emptyTitle="No payments for this farmer yet"
        />
      </Modal>

      {/* Edit Farmer Details Modal (Admin only — financial records remain read-only) */}
      <Modal
        isOpen={Boolean(editingFarmer)}
        title="Edit Farmer Details"
        subtitle="Updates profile details everywhere while preserving all previous payment history."
        onClose={() => !savingFarmer && setEditingFarmer(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditingFarmer(null)} disabled={savingFarmer}>
              Cancel
            </Button>
            <Button type="submit" form="edit-farmer-details-form" variant="primary" disabled={savingFarmer}>
              {savingFarmer ? 'Saving...' : 'Save Changes'}
            </Button>
          </>
        }
      >
        <form id="edit-farmer-details-form" onSubmit={handleSaveFarmerDetails} noValidate>
          {farmerFormError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={farmerFormError} onClose={() => setFarmerFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Farmer Name *"
              name="farmer_edit_name"
              value={farmerForm.name}
              onChange={(e) => setFarmerForm((p) => ({ ...p, name: e.target.value }))}
              required
              disabled={savingFarmer}
            />
            <InputField
              label="Mobile Number"
              name="farmer_edit_phone"
              value={farmerForm.phone}
              onChange={(e) => setFarmerForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="10-digit mobile number"
              disabled={savingFarmer}
            />
            <InputField
              label="Email Address"
              name="farmer_edit_email"
              type="email"
              value={farmerForm.email}
              onChange={(e) => setFarmerForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="Optional email address"
              disabled={savingFarmer}
            />
            <InputField
              label="Village"
              name="farmer_edit_village"
              as="select"
              placeholder="Select village"
              options={villages.map((v) => ({ value: String(getId(v)), label: v.name }))}
              value={farmerForm.village_id}
              onChange={(e) => setFarmerForm((p) => ({ ...p, village_id: e.target.value }))}
              disabled={savingFarmer}
            />
            <InputField
              label="Address"
              name="farmer_edit_address"
              as="textarea"
              value={farmerForm.address}
              onChange={(e) => setFarmerForm((p) => ({ ...p, address: e.target.value }))}
              fullWidth
              disabled={savingFarmer}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
