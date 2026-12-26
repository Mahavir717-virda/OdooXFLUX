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
        onClose={() => setSelectedInvoice(null)}
        footer={
          <>
            <Button variant="outline" icon={Printer} onClick={() => window.print()}>
              Print Invoice
            </Button>
            <Button variant="primary" onClick={() => setSelectedInvoice(null)}>
              Close
            </Button>
          </>
        }
      >
        {selectedInvoice && (
          <div>
            <div className="detail-grid" style={{ marginBottom: 18 }}>
              <div className="detail-item">
                <span className="detail-label">Farmer</span>
                <span className="detail-value">
                  {selectedInvoice.farmer_name || selectedInvoice.farmer?.name || '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Invoice Date</span>
                <span className="detail-value">
                  {selectedInvoice.invoice_date
                    ? String(selectedInvoice.invoice_date).slice(0, 10)
                    : '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Equipment / Tool</span>
                <span className="detail-value">
                  {selectedInvoice.equipment_name ||
                    selectedInvoice.tool_name ||
                    selectedInvoice.equipment_type ||
                    '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Status</span>
                <span className="detail-value">
                  <StatusBadge status={selectedInvoice.status || 'Unpaid'} />
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Actual Hours</span>
                <span className="detail-value">
                  {selectedInvoice.actual_hours ?? '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Actual Acres</span>
                <span className="detail-value">
                  {selectedInvoice.actual_acres ?? selectedInvoice.actual_area_acres ?? '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Rental Rate</span>
                <span className="detail-value">
                  {selectedInvoice.rental_rate !== undefined
                    ? `₹${selectedInvoice.rental_rate}${selectedInvoice.rate_unit ? ` / ${selectedInvoice.rate_unit}` : ''}`
                    : '—'}
                </span>
              </div>
            </div>

            {jobItems.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <h4 style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>
                  Job / Line Items
                </h4>
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Description / Job</th>
                        <th>Qty</th>
                        <th>Unit</th>
                        <th>Rate</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobItems.map((item, idx) => (
                        <tr key={item.id ?? idx}>
                          <td>{item.description || item.equipment_name || item.tool_name || `Job ${idx + 1}`}</td>
                          <td>{item.quantity ?? item.actual_hours ?? item.actual_acres ?? '—'}</td>
                          <td>{item.unit || '—'}</td>
                          <td>{item.unit_rate !== undefined || item.rate !== undefined ? `₹${item.unit_rate ?? item.rate}` : '—'}</td>
                          <td>{money(item.amount ?? item.subtotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="invoice-summary-box">
              <div className="invoice-summary-row">
                <span>Late Fee</span>
                <span>{money(selectedInvoice.late_fee ?? 0)}</span>
              </div>
              <div className="invoice-summary-row">
                <span>Damage Deduction</span>
                <span>{money(selectedInvoice.damage_deduction ?? 0)}</span>
              </div>
              <div className="invoice-summary-row">
                <span>Tax</span>
                <span>{money(selectedInvoice.tax_amount ?? selectedInvoice.tax ?? 0)}</span>
              </div>
              <div className="invoice-summary-row total">
                <span>Total</span>
                <span>{money(selectedInvoice.total_amount ?? selectedInvoice.total)}</span>
              </div>
              <div className="invoice-summary-row">
                <span>Amount Paid</span>
                <span>{money(selectedInvoice.paid_amount ?? selectedInvoice.amount_paid ?? 0)}</span>
              </div>
              <div className="invoice-summary-row total">
                <span>Outstanding</span>
                <span>
                  {money(
                    selectedInvoice.balance_amount ??
                      selectedInvoice.outstanding_amount ??
                      Number(selectedInvoice.total_amount ?? selectedInvoice.total ?? 0) -
                        Number(selectedInvoice.paid_amount ?? selectedInvoice.amount_paid ?? 0)
                  )}
                </span>
              </div>
            </div>
          </div>
        )}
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
