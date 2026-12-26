import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, FileText, Plus, Printer, RefreshCw } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { billingApi, bookingsApi, notificationsApi, toolRentalsApi } from '../services/api';
import dhartiLogo from '../assets/dharti-logo.png';

function getId(item) {
  return item?.id ?? item?._id;
}

function money(val) {
  if (val === undefined || val === null || val === '') return '—';
  const num = Number(val);
  return Number.isNaN(num) ? '—' : `₹${num.toFixed(2)}`;
}

export default function Billing() {
  const [activeTab, setActiveTab] = useState('invoices');
  const [invoices, setInvoices] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [retryingNotifId, setRetryingNotifId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [signature, setSignature] = useState('');
  const [signatureError, setSignatureError] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [genOpen, setGenOpen] = useState(false);
  const [genSource, setGenSource] = useState('booking');
  const [genTargetId, setGenTargetId] = useState('');
  const [genDueDate, setGenDueDate] = useState('');
  const [completedBookings, setCompletedBookings] = useState([]);
  const [returnedRentals, setReturnedRentals] = useState([]);
  const [genError, setGenError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [success, setSuccess] = useState('');

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, remList, notifList] = await Promise.all([
        billingApi.list(),
        billingApi.getReminders().catch(() => []),
        notificationsApi.list({ limit: 50 }).catch(() => []),
      ]);
      setInvoices(list);
      setReminders(remList);
      setNotifications(notifList);
    } catch (err) {
      setError(err?.message || 'Failed to load invoices.');
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      billingApi.list(),
      billingApi.getReminders().catch(() => []),
      notificationsApi.list({ limit: 50 }).catch(() => []),
    ])
      .then(([list, remList, notifList]) => {
        if (!active) return;
        setInvoices(list);
        setReminders(remList);
        setNotifications(notifList);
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
  }, []);

  const filteredInvoices = useMemo(() => {
    const query = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const status = String(inv.status || '').toLowerCase();
      if (statusFilter && status !== statusFilter.toLowerCase()) return false;
      if (!query) return true;
      const num = String(inv.invoice_number || inv.invoiceNo || getId(inv) || '').toLowerCase();
      const farmer = String(inv.farmer_name || inv.farmer?.name || '').toLowerCase();
      return num.includes(query) || farmer.includes(query);
    });
  }, [invoices, search, statusFilter]);

  const openDetails = async (invoice) => {
    setSelectedInvoice(invoice);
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

  const columns = [
    {
      key: 'invoice_number',
      label: 'Invoice #',
      render: (row) => row.invoice_number || row.invoiceNo || `#${getId(row)}`,
    },
    {
      key: 'farmer',
      label: 'Farmer',
      render: (row) => row.farmer_name || row.farmer?.name || '—',
    },
    {
      key: 'reference',
      label: 'Booking / Tool Rental',
      render: (row) =>
        row.booking_code ||
        (row.booking_id ? `Booking #${row.booking_id}` : '') ||
        (row.tool_rental_id ? `Tool Rental #${row.tool_rental_id}` : '') ||
        '—',
    },
    {
      key: 'invoice_date',
      label: 'Invoice Date',
      render: (row) =>
        row.invoice_date ? String(row.invoice_date).slice(0, 10) : '—',
    },
    {
      key: 'total_amount',
      label: 'Total',
      render: (row) => money(row.total_amount ?? row.total),
    },
    {
      key: 'paid_amount',
      label: 'Paid',
      render: (row) => money(row.paid_amount ?? row.amount_paid ?? 0),
    },
    {
      key: 'balance',
      label: 'Balance',
      render: (row) => {
        const balance =
          row.balance_amount ??
          row.outstanding_amount ??
          Number(row.total_amount ?? row.total ?? 0) -
            Number(row.paid_amount ?? row.amount_paid ?? 0);
        return money(balance);
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Unpaid'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <Button variant="outline" size="sm" icon={Eye} onClick={() => openDetails(row)}>
          View
        </Button>
      ),
    },
  ];

  const openGenerateModal = async () => {
    setGenOpen(true);
    setGenError('');
    setGenTargetId('');
    setGenDueDate('');
    try {
      const [bkList, trList] = await Promise.all([
        bookingsApi.list({ status: 'completed' }).catch(() => []),
        toolRentalsApi.listRentals({ status: 'returned' }).catch(() => []),
      ]);
      setCompletedBookings(bkList);
      setReturnedRentals(trList);
    } catch {
      // Keep empty lists if unavailable
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!genTargetId) {
      setGenError('Select a completed booking or returned tool rental.');
      return;
    }
    setGenerating(true);
    setGenError('');
    setSuccess('');
    try {
      const payload = genDueDate ? { due_date: genDueDate } : {};
      if (genSource === 'booking') {
        await billingApi.generateFromBooking(genTargetId, payload);
      } else {
        await billingApi.generateFromToolRental(genTargetId, payload);
      }
      setSuccess('Invoice generated successfully.');
      setGenOpen(false);
      await loadInvoices();
    } catch (err) {
      setGenError(err?.message || 'Failed to generate invoice.');
    } finally {
      setGenerating(false);
    }
  };

  const jobItems = Array.isArray(selectedInvoice?.line_items)
    ? selectedInvoice.line_items
    : Array.isArray(selectedInvoice?.items)
    ? selectedInvoice.items
    : Array.isArray(selectedInvoice?.jobs)
    ? selectedInvoice.jobs
    : [];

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
          : 'WhatsApp payment reminder processed (status saved below).'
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
          ? 'Notification retried and accepted by WhatsApp API (awaiting delivery).'
          : `Retry finished with status: ${res?.status || 'failed'} (${res?.error_message || res?.error_code || ''}).`
      );
      await loadInvoices();
    } catch (err) {
      setError(err?.message || 'Failed to retry notification.');
    } finally {
      setRetryingNotifId(null);
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Invoices"
        description="Review generated invoices, job breakdowns, payments received, and outstanding balances."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadInvoices} disabled={loading}>
              Refresh
            </Button>
            <Button variant="primary" icon={Plus} onClick={openGenerateModal}>
              Generate Invoice
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadInvoices} />}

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
              options={['Unpaid', 'Partial', 'Paid', 'Overdue', 'Draft']}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={filteredInvoices}
          loading={loading}
          emptyIcon={FileText}
          emptyTitle="No invoices found"
          emptyDescription="Generated invoices from completed jobs and tool rentals will appear here."
        />
      </section>
      ) : (
      <>
      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Pending Payment Reminders</h3>
            <p className="card-subtitle">Unpaid and partially paid invoices ordered by due date (max 1 WhatsApp reminder per invoice/day)</p>
          </div>
        </div>
        <DataTable
          columns={[
            { key: 'id', label: 'Invoice #', render: (r) => `#${r.id}` },
            { key: 'farmer_name', label: 'Farmer', render: (r) => r.farmer_name || '—' },
            { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
            {
              key: 'due_date',
              label: 'Due Date',
              render: (r) => (r.due_date ? String(r.due_date).slice(0, 10) : '—'),
            },
            {
              key: 'balance_amount',
              label: 'Balance Due',
              render: (r) => money(r.balance_amount),
            },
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
            <p className="card-subtitle">Recent template messages, delivery webhook states, failures, and retries</p>
          </div>
        </div>
        <DataTable
          columns={[
            { key: 'event_type', label: 'Event', render: (r) => String(r.event_type || '').replace(/_/g, ' ') },
            { key: 'farmer_name', label: 'Farmer', render: (r) => r.farmer_name || '—' },
            { key: 'recipient_phone', label: 'Phone', render: (r) => r.recipient_phone || '—' },
            { key: 'language_code', label: 'Lang', render: (r) => String(r.language_code || 'hi').toUpperCase() },
            {
              key: 'status',
              label: 'Status',
              render: (r) => {
                const st = String(r.status || 'pending').toLowerCase();
                const variant =
                  st === 'delivered' || st === 'read'
                    ? 'success'
                    : st === 'sent'
                    ? 'info'
                    : st === 'failed'
                    ? 'danger'
                    : 'warning';
                return <StatusBadge status={st} variant={variant} />;
              },
            },
            {
              key: 'error_message',
              label: 'Details / Failure Reason',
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
          emptyTitle="No WhatsApp notifications logged yet"
          emptyDescription="Notifications appear here when bookings, assignments, invoices, reminders, or breakdowns occur."
        />
      </section>
      </>
      )}

      <Modal
        isOpen={Boolean(selectedInvoice)}
        title={
          selectedInvoice
            ? `Invoice ${selectedInvoice.invoice_number || selectedInvoice.invoiceNo || `#${getId(selectedInvoice)}`}`
            : 'Invoice Details'
        }
        subtitle={
          detailLoading
            ? 'Refreshing latest invoice balance...'
            : 'Dharti Agri Rentals — Billing Statement'
        }
        size="lg"
        onClose={() => {
          setSelectedInvoice(null);
          setSignatureError('');
        }}
        footer={
          <>
            <Button
              variant="outline"
              icon={Printer}
              onClick={() => {
                if (!signature.trim()) {
                  setSignatureError('Please add an authorized signature before printing.');
                  document.getElementById('inv-signature-input')?.focus();
                  return;
                }
                setSignatureError('');
                window.print();
              }}
            >
              Print Invoice
            </Button>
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
        {selectedInvoice && (() => {
          const invNumber =
            selectedInvoice.invoice_number ||
            selectedInvoice.invoiceNo ||
            `#${getId(selectedInvoice)}`;
          const totalAmount = Number(selectedInvoice.total_amount ?? selectedInvoice.total ?? 0);
          const paidAmount = Number(
            selectedInvoice.paid_amount ?? selectedInvoice.amount_paid ?? 0
          );
          const balanceAmount = Number(
            selectedInvoice.balance_amount ??
              selectedInvoice.outstanding_amount ??
              totalAmount - paidAmount
          );
          const lateFee = Number(selectedInvoice.late_fee ?? 0);
          const damageDeduction = Number(selectedInvoice.damage_deduction ?? 0);
          const taxAmount = Number(selectedInvoice.tax_amount ?? selectedInvoice.tax ?? 0);
          const eqName =
            selectedInvoice.equipment_name ||
            selectedInvoice.tool_name ||
            selectedInvoice.equipment_type ||
            '—';
          const rateText =
            selectedInvoice.rental_rate !== undefined
              ? `₹${selectedInvoice.rental_rate}${selectedInvoice.rate_unit ? ` / ${selectedInvoice.rate_unit}` : ''}`
              : '—';

          return (
            <div className="inv-sheet">
              {/* Letterhead */}
              <div className="inv-head">
                <div className="inv-brand">
                  <img src={dhartiLogo} alt="Dharti Agri Rentals" className="inv-logo" />
                  <div>
                    <h2 className="inv-brand-name">Dharti Agri Rentals</h2>
                    <p className="inv-brand-sub">Agricultural Equipment Rental &amp; Services</p>
                  </div>
                </div>
                <div className="inv-title-block">
                  <div className="inv-doc-label">INVOICE</div>
                  <div className="inv-doc-no">{invNumber}</div>
                  <div className="inv-status-wrap">
                    <StatusBadge status={selectedInvoice.status || 'Unpaid'} />
                  </div>
                </div>
              </div>

              {/* Meta & Parties */}
              <div className="inv-meta-grid">
                <div className="inv-box">
                  <div className="inv-box-title">Bill To</div>
                  <div className="inv-box-main">
                    {selectedInvoice.farmer_name || selectedInvoice.farmer?.name || '—'}
                  </div>
                  {(selectedInvoice.village_name || selectedInvoice.farmer?.village_name) && (
                    <div className="inv-box-sub">
                      Village: {selectedInvoice.village_name || selectedInvoice.farmer?.village_name}
                    </div>
                  )}
                  {(selectedInvoice.farmer_phone || selectedInvoice.farmer?.phone) && (
                    <div className="inv-box-sub">
                      Phone: {selectedInvoice.farmer_phone || selectedInvoice.farmer?.phone}
                    </div>
                  )}
                </div>

                <div className="inv-box">
                  <div className="inv-box-title">Invoice Details</div>
                  <div className="inv-kv">
                    <span>Invoice Date</span>
                    <b>
                      {selectedInvoice.invoice_date
                        ? String(selectedInvoice.invoice_date).slice(0, 10)
                        : '—'}
                    </b>
                  </div>
                  {selectedInvoice.due_date && (
                    <div className="inv-kv">
                      <span>Due Date</span>
                      <b>{String(selectedInvoice.due_date).slice(0, 10)}</b>
                    </div>
                  )}
                  <div className="inv-kv">
                    <span>Equipment / Tool</span>
                    <b>{eqName}</b>
                  </div>
                </div>
              </div>

              {/* Work Metrics Strip */}
              <div className="inv-metrics">
                <div className="inv-metric">
                  <span>Actual Hours</span>
                  <b>{selectedInvoice.actual_hours ?? '—'}</b>
                </div>
                <div className="inv-metric">
                  <span>Actual Acres</span>
                  <b>{selectedInvoice.actual_acres ?? selectedInvoice.actual_area_acres ?? '—'}</b>
                </div>
                <div className="inv-metric">
                  <span>Rental Rate</span>
                  <b>{rateText}</b>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="inv-table-wrap">
                <table className="inv-table">
                  <thead>
                    <tr>
                      <th style={{ width: 42 }}>#</th>
                      <th>Description / Job</th>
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
                          <td>
                            {item.description ||
                              item.equipment_name ||
                              item.tool_name ||
                              `Job ${idx + 1}`}
                          </td>
                          <td className="num">
                            {item.quantity ?? item.actual_hours ?? item.actual_acres ?? '—'}
                          </td>
                          <td>{item.unit || '—'}</td>
                          <td className="num">
                            {item.unit_rate !== undefined || item.rate !== undefined
                              ? `₹${item.unit_rate ?? item.rate}`
                              : '—'}
                          </td>
                          <td className="num">
                            <b>{money(item.amount ?? item.subtotal)}</b>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td>1</td>
                        <td>{eqName !== '—' ? `${eqName} Rental Service` : 'Equipment Rental Service'}</td>
                        <td className="num">
                          {selectedInvoice.actual_hours ??
                            selectedInvoice.actual_acres ??
                            selectedInvoice.actual_area_acres ??
                            '—'}
                        </td>
                        <td>{selectedInvoice.rate_unit || '—'}</td>
                        <td className="num">{rateText}</td>
                        <td className="num">
                          <b>{money(totalAmount)}</b>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Summary & Totals */}
              <div className="inv-bottom-grid">
                <div className="inv-notes">
                  <div className="inv-box-title">Notes &amp; Terms</div>
                  <p>
                    Thank you for choosing Dharti Agri Rentals. Please verify the work hours
                    and completed field area listed above. Keep this invoice for your records.
                  </p>
                </div>

                <div className="inv-totals">
                  <div className="inv-total-row">
                    <span>Late Fee</span>
                    <span>{money(lateFee)}</span>
                  </div>
                  <div className="inv-total-row">
                    <span>Damage Deduction</span>
                    <span>{money(damageDeduction)}</span>
                  </div>
                  <div className="inv-total-row">
                    <span>Tax</span>
                    <span>{money(taxAmount)}</span>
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

              {/* Footer / Signature */}
              <div className="inv-footer">
                <div className="inv-sign-note">
                  This is a computer-generated invoice from Dharti Agri Rentals.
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
      </Modal>

      <Modal
        isOpen={genOpen}
        title="Generate Invoice"
        subtitle="Create an invoice from a completed booking or returned tool rental."
        onClose={() => !generating && setGenOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setGenOpen(false)} disabled={generating}>
              Cancel
            </Button>
            <Button type="submit" form="generate-invoice-form" variant="primary" disabled={generating}>
              {generating ? 'Generating...' : 'Generate Invoice'}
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
              label="Invoice Source"
              name="genSource"
              as="select"
              options={[
                { value: 'booking', label: 'Completed Booking' },
                { value: 'tool_rental', label: 'Returned Tool Rental' },
              ]}
              value={genSource}
              onChange={(e) => {
                setGenSource(e.target.value);
                setGenTargetId('');
              }}
              disabled={generating}
            />
            <InputField
              label="Due Date (Optional)"
              name="genDueDate"
              type="date"
              value={genDueDate}
              onChange={(e) => setGenDueDate(e.target.value)}
              disabled={generating}
            />
            <InputField
              label={genSource === 'booking' ? 'Completed Booking' : 'Returned Tool Rental'}
              name="genTargetId"
              as="select"
              placeholder={
                genSource === 'booking' ? 'Select completed booking' : 'Select returned tool rental'
              }
              options={
                genSource === 'booking'
                  ? completedBookings.map((b) => ({
                      value: String(getId(b)),
                      label: `#${getId(b)} — ${b.farmer_name || 'Farmer'} (${b.equipment_type || ''})`,
                    }))
                  : returnedRentals.map((r) => ({
                      value: String(getId(r)),
                      label: `#${getId(r)} — ${r.farmer_name || 'Farmer'} (${r.equipment_name || r.tool_name || ''})`,
                    }))
              }
              value={genTargetId}
              onChange={(e) => setGenTargetId(e.target.value)}
              required
              fullWidth
              disabled={generating}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
