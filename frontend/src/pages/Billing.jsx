import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, FileText, Printer, RefreshCw } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner } from '../components/StateMessage';
import { billingApi } from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
}

function money(val) {
  if (val === undefined || val === null || val === '') return '—';
  const num = Number(val);
  return Number.isNaN(num) ? '—' : `₹${num.toFixed(2)}`;
}

export default function Billing() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await billingApi.list();
      setInvoices(list);
    } catch (err) {
      setError(err?.message || 'Failed to load invoices.');
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    billingApi
      .list()
      .then((list) => {
        if (active) setInvoices(list);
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

  const jobItems = Array.isArray(selectedInvoice?.items)
    ? selectedInvoice.items
    : Array.isArray(selectedInvoice?.jobs)
    ? selectedInvoice.jobs
    : [];

  return (
    <div className="page">
      <PageHeader
        title="Invoices"
        description="Review generated invoices, job breakdowns, payments received, and outstanding balances."
        actions={
          <Button variant="outline" icon={RefreshCw} onClick={loadInvoices} disabled={loading}>
            Refresh
          </Button>
        }
      />

      {error && !loading && <ErrorBanner message={error} onRetry={loadInvoices} />}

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
                        <th>Hours</th>
                        <th>Acres</th>
                        <th>Rate</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobItems.map((item, idx) => (
                        <tr key={item.id ?? idx}>
                          <td>{item.description || item.equipment_name || item.tool_name || `Job ${idx + 1}`}</td>
                          <td>{item.actual_hours ?? item.hours ?? '—'}</td>
                          <td>{item.actual_acres ?? item.acres ?? '—'}</td>
                          <td>{item.rate !== undefined ? `₹${item.rate}` : '—'}</td>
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
    </div>
  );
}
