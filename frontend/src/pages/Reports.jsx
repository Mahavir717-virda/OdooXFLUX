import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Fuel,
  IndianRupee,
  Plus,
  Printer,
  RefreshCw,
  Share2,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DashboardCard from '../components/DashboardCard';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import Loading from '../components/Loading';
import StatusBadge from '../components/StatusBadge';
import OperatorWagesPanel from '../components/OperatorWagesPanel';
import SubsidyPanel from '../components/SubsidyPanel';
import EmiPanel from '../components/EmiPanel';
import { EmptyState, ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { USE_MOCK_DATA } from '../config/appConfig';
import {
  equipmentApi,
  farmersApi,
  operatorsApi,
  reportsApi,
  villagesApi,
} from '../services/api';

const CHART_COLORS = ['#143d28', '#1f5c39', '#d69a3a', '#4d8a64', '#96610a', '#7da28a'];

const PERIOD_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'season', label: 'This Season' },
  { value: 'financial_year', label: 'This Financial Year' },
  { value: 'last_financial_year', label: 'Last Financial Year' },
  { value: 'custom', label: 'Custom Range' },
];

const EXPENSE_CATEGORIES = [
  { value: 'diesel', label: 'Diesel' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'spare_parts', label: 'Spare Parts' },
  { value: 'operator_wages', label: 'Operator Wages' },
  { value: 'emi', label: 'Loan EMI' },
  { value: 'other', label: 'Other Operational' },
];

function money(val) {
  const num = Number(val ?? 0);
  return Number.isNaN(num)
    ? '₹0.00'
    : `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function prettyLabel(raw) {
  return String(raw || '—')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(val) {
  if (!val) return '—';
  return String(val).slice(0, 10);
}

export default function Reports() {
  const [activeTab, setActiveTab] = useState('revenue');

  // Global Filters
  const [period, setPeriod] = useState('financial_year');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [villageId, setVillageId] = useState('');
  const [farmerId, setFarmerId] = useState('');
  const [operatorId, setOperatorId] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('');

  // Reference lists for filters
  const [equipmentList, setEquipmentList] = useState([]);
  const [villages, setVillages] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [operators, setOperators] = useState([]);

  // Report state
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [exporting, setExporting] = useState('');

  // Record Expense Modal
  const [expOpen, setExpOpen] = useState(false);
  const [expForm, setExpForm] = useState({
    category: 'spare_parts',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    equipment_id: '',
    payment_method: 'cash',
    description: '',
    notes: '',
    attachment_url: '',
  });
  const [duesSearch, setDuesSearch] = useState('');
  const [duesOverdueOnly, setDuesOverdueOnly] = useState(false);
  const [duesSort, setDuesSort] = useState('balance_desc');
  const [expError, setExpError] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const buildParams = useCallback(() => {
    const params = { period };
    if (period === 'custom' && fromDate && toDate) {
      params.from_date = fromDate;
      params.to_date = toDate;
    }
    if (equipmentId) params.equipment_id = equipmentId;
    if (villageId) params.village_id = villageId;
    if (farmerId) params.farmer_id = farmerId;
    if (operatorId) params.operator_id = operatorId;
    if (expenseCategory) params.expense_category = expenseCategory;
    return params;
  }, [period, fromDate, toDate, equipmentId, villageId, farmerId, operatorId, expenseCategory]);

  const loadReport = useCallback(async () => {
    if (period === 'custom' && (!fromDate || !toDate)) return;
    setLoading(true);
    setError('');
    try {
      const [data, eq, vl, fm, op] = await Promise.all([
        reportsApi.getAnalytics(buildParams()),
        equipmentApi.list().catch(() => []),
        villagesApi.list().catch(() => []),
        farmersApi.list().catch(() => []),
        operatorsApi.list().catch(() => []),
      ]);
      setReport(data);
      setEquipmentList(eq);
      setVillages(vl);
      setFarmers(fm);
      setOperators(op);
    } catch (err) {
      setError(err?.message || 'Failed to load analytics report.');
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [period, fromDate, toDate, buildParams]);

  useEffect(() => {
    if (period === 'custom' && (!fromDate || !toDate)) return;
    let active = true;
    Promise.all([
      reportsApi.getAnalytics(buildParams()),
      equipmentApi.list().catch(() => []),
      villagesApi.list().catch(() => []),
      farmersApi.list().catch(() => []),
      operatorsApi.list().catch(() => []),
    ])
      .then(([data, eq, vl, fm, op]) => {
        if (!active) return;
        setReport(data);
        setEquipmentList(eq);
        setVillages(vl);
        setFarmers(fm);
        setOperators(op);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load analytics report.');
        setReport(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, fromDate, toDate, buildParams]);

  const handleExportPdf = async () => {
    setExporting('pdf');
    setError('');
    try {
      await reportsApi.exportPdf(buildParams());
    } catch (err) {
      setError(err?.message || 'Failed to export PDF report.');
    } finally {
      setExporting('');
    }
  };

  const handleExportExcel = async () => {
    setExporting('excel');
    setError('');
    try {
      await reportsApi.exportExcel(buildParams());
    } catch (err) {
      setError(err?.message || 'Failed to export Excel report.');
    } finally {
      setExporting('');
    }
  };

  const handleShare = async () => {
    const s = report?.summary || {};
    const text = `Dharti Agri Rentals Report (${report?.period?.label || period})\nRevenue: ${money(s.total_revenue)}\nCollected: ${money(s.total_collected)}\nExpenses: ${money(s.total_expenses)}\nNet Profit: ${money(s.net_profit)}\nOutstanding Dues: ${money(s.outstanding_dues)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Dharti Agri Analytics Report', text });
      } else {
        await navigator.clipboard.writeText(text);
        setSuccess('Report summary copied to clipboard.');
      }
    } catch {
      // User cancelled share
    }
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    if (!expForm.amount || Number(expForm.amount) <= 0) {
      setExpError('Enter a valid expense amount greater than 0.');
      return;
    }
    if (!expForm.description.trim()) {
      setExpError('Description is required.');
      return;
    }
    setSavingExp(true);
    setExpError('');
    try {
      await reportsApi.addExpense(expForm);
      setSuccess('Operational expense recorded successfully.');
      setExpOpen(false);
      setExpForm({
        category: 'spare_parts',
        amount: '',
        expense_date: new Date().toISOString().slice(0, 10),
        equipment_id: '',
        payment_method: 'cash',
        description: '',
        notes: '',
        attachment_url: '',
      });
      await loadReport();
    } catch (err) {
      setExpError(err?.message || 'Failed to record expense.');
    } finally {
      setSavingExp(false);
    }
  };

  const clearFilters = () => {
    setPeriod('financial_year');
    setFromDate('');
    setToDate('');
    setEquipmentId('');
    setVillageId('');
    setFarmerId('');
    setOperatorId('');
    setExpenseCategory('');
  };

  const s = report?.summary || {};
  const rev = report?.revenue || {};
  const exp = report?.expenses || { items: [], by_category: [], by_month: [] };
  const utilData = report?.utilization || { items: [], highest: null, lowest: null };
  const utilItems = Array.isArray(utilData) ? utilData : utilData.items || [];
  const dues = report?.dues || { by_village: [], by_farmer: [], overdue_invoices: [] };
  const filteredFarmerDues = (dues.by_farmer || [])
    .filter((f) => {
      if (duesOverdueOnly && Number(f.overdue_amount ?? 0) <= 0) return false;
      const q = duesSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        String(f.farmer_name || '').toLowerCase().includes(q) ||
        String(f.mobile_number || '').toLowerCase().includes(q) ||
        String(f.village_name || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (duesSort === 'overdue_desc') return Number(b.days_overdue || 0) - Number(a.days_overdue || 0);
      if (duesSort === 'name_asc') return String(a.farmer_name || '').localeCompare(String(b.farmer_name || ''));
      if (duesSort === 'due_date_asc') return String(a.due_date || '9999').localeCompare(String(b.due_date || '9999'));
      return Number(b.outstanding_balance || 0) - Number(a.outstanding_balance || 0);
    });

  return (
    <div className="page">
      <PageHeader
        title="Reports & Analytics"
        description="Real-time financial performance, machine profitability, utilization, wages, subsidies, and dues."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadReport} disabled={loading}>
              Refresh
            </Button>
            <Button
              variant="outline"
              icon={Download}
              onClick={handleExportPdf}
              disabled={exporting === 'pdf' || loading}
            >
              {exporting === 'pdf' ? 'Exporting...' : 'PDF'}
            </Button>
            <Button
              variant="outline"
              icon={FileSpreadsheet}
              onClick={handleExportExcel}
              disabled={exporting === 'excel' || loading}
            >
              {exporting === 'excel' ? 'Exporting...' : 'Excel'}
            </Button>
            <Button variant="outline" icon={Printer} onClick={() => window.print()}>
              Print
            </Button>
            <Button variant="outline" icon={Share2} onClick={handleShare}>
              Share
            </Button>
          </>
        }
      />

      {USE_MOCK_DATA && (
        <div className="api-notice">
          <strong>Live Database Required for Reports:</strong> No fake financial data is shown. Set{' '}
          <code>VITE_USE_MOCK_DATA=false</code> in <code>frontend/.env.local</code> and restart Vite to load real database aggregations.
        </div>
      )}

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadReport} />}

      {/* Global Filters */}
      <section className="card no-print">
        <div className="card-body">
          <div className="filter-bar" style={{ flexWrap: 'wrap' }}>
            <InputField
              name="period"
              as="select"
              options={PERIOD_OPTIONS}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
            {period === 'custom' && (
              <>
                <InputField
                  name="fromDate"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
                <InputField
                  name="toDate"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </>
            )}
            <InputField
              name="equipmentFilter"
              as="select"
              placeholder="All Equipment"
              options={equipmentList.map((e) => ({ value: String(e.id), label: e.name }))}
              value={equipmentId}
              onChange={(e) => setEquipmentId(e.target.value)}
            />
            <InputField
              name="villageFilter"
              as="select"
              placeholder="All Villages"
              options={villages.map((v) => ({ value: String(v.id), label: v.name }))}
              value={villageId}
              onChange={(e) => setVillageId(e.target.value)}
            />
            <InputField
              name="farmerFilter"
              as="select"
              placeholder="All Farmers"
              options={farmers.map((f) => ({ value: String(f.id), label: f.name }))}
              value={farmerId}
              onChange={(e) => setFarmerId(e.target.value)}
            />
            <InputField
              name="operatorFilter"
              as="select"
              placeholder="All Operators"
              options={operators.map((o) => ({ value: String(o.id), label: o.name }))}
              value={operatorId}
              onChange={(e) => setOperatorId(e.target.value)}
            />
            <InputField
              name="expenseCatFilter"
              as="select"
              placeholder="All Expense Categories"
              options={EXPENSE_CATEGORIES}
              value={expenseCategory}
              onChange={(e) => setExpenseCategory(e.target.value)}
            />
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear Filters
            </Button>
          </div>
          {expenseCategory && activeTab !== 'expenses' && (
            <p style={{ marginTop: 8, fontSize: 12.5, color: '#96610a' }}>
              Note: The <strong>{prettyLabel(expenseCategory)}</strong> category filter applies to the <strong>Expense Report</strong> tab.
            </p>
          )}
        </div>
      </section>

      {/* Report Tabs */}
      <div className="tabs no-print" role="tablist">
        {[
          ['revenue', 'Revenue Report'],
          ['expenses', 'Expense Report'],
          ['profitability', 'Machine Profitability'],
          ['utilization', 'Machine Utilization'],
          ['dues', 'Outstanding Dues'],
          ['wages', 'Operator Wages'],
          ['subsidies', 'Subsidy & EMIs'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={`tab-btn ${activeTab === id ? 'active' : ''}`}
            onClick={() => setActiveTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <section className="card">
          <Loading message="Calculating reports from database..." />
        </section>
      ) : (
        <>
          {activeTab === 'revenue' && (() => {
            // Merge monthly invoiced revenue & verified payments collected into one dual-series dataset
            const trendMap = new Map();
            (rev.by_month || []).forEach((r) => {
              trendMap.set(r.month, {
                month: r.month,
                revenue: Number(r.revenue || 0),
                collected: 0,
              });
            });
            (rev.collections_by_month || []).forEach((c) => {
              const entry = trendMap.get(c.month) || {
                month: c.month,
                revenue: 0,
                collected: 0,
              };
              entry.collected = Number(c.collected || 0);
              trendMap.set(c.month, entry);
            });
            const monthlyTrend = Array.from(trendMap.values()).sort((a, b) =>
              a.month.localeCompare(b.month)
            );

            return (
              <div className="page" style={{ gap: 18 }}>
                {/* 4. Revenue Summary Strip */}
                <div className="stats-grid kpis-gradient" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))' }}>
                  <DashboardCard title="Total Invoiced" value={money(s.total_revenue)} helper="Excludes cancelled" icon={IndianRupee} />
                  <DashboardCard title="Collected" value={money(s.total_collected)} helper="Verified Cash + UPI" icon={CheckCircle2} />
                  <DashboardCard title="Outstanding" value={money(s.outstanding_dues)} helper="Pending receivables" icon={CreditCard} />
                  <DashboardCard title="Invoice Count" value={s.invoice_count ?? 0} helper="Active invoices" icon={BarChart3} />
                  <DashboardCard title="Avg Invoice Value" value={money(s.avg_invoice_value)} helper="Per invoice" icon={TrendingUp} />
                </div>

                {/* 1. Revenue by Equipment Type & 2. Revenue by Season */}
                <div className="grid-2">
                  <section className="card">
                    <div className="card-body">
                      <h3 className="card-title">Revenue by Equipment Type</h3>
                      {(rev.by_equipment_type || []).length === 0 ? (
                        <EmptyState title="No revenue data for selected period" />
                      ) : (
                        <ResponsiveContainer width="100%" height={260}>
                          <BarChart data={rev.by_equipment_type.map((r) => ({ name: prettyLabel(r.equipment_type), revenue: Number(r.revenue) }))}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                            <XAxis dataKey="name" fontSize={12} />
                            <YAxis fontSize={12} />
                            <Tooltip formatter={(v) => money(v)} />
                            <Bar dataKey="revenue" name="Invoiced Revenue" fill="#143d28" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </section>

                  <section className="card">
                    <div className="card-body">
                      <h3 className="card-title">Revenue by Season</h3>
                      {(rev.by_season || []).length === 0 ? (
                        <EmptyState title="No seasonal revenue data" />
                      ) : (
                        <ResponsiveContainer width="100%" height={260}>
                          <PieChart>
                            <Pie
                              data={rev.by_season.map((r) => ({ name: r.season, value: Number(r.revenue) }))}
                              dataKey="value"
                              nameKey="name"
                              outerRadius={90}
                              label
                            >
                              {rev.by_season.map((_, idx) => (
                                <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip formatter={(v) => money(v)} />
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </section>
                </div>

                {/* 3. Monthly Revenue & Collection Trend (2 separate series) */}
                <section className="card">
                  <div className="card-body">
                    <h3 className="card-title">Monthly Revenue &amp; Collection Trend</h3>
                    {monthlyTrend.length === 0 ? (
                      <EmptyState title="No monthly revenue or collection records" />
                    ) : (
                      <ResponsiveContainer width="100%" height={260}>
                        <LineChart data={monthlyTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                          <XAxis dataKey="month" fontSize={12} />
                          <YAxis fontSize={12} />
                          <Tooltip formatter={(v) => money(v)} />
                          <Legend />
                          <Line type="monotone" dataKey="revenue" name="Invoiced Revenue" stroke="#143d28" strokeWidth={2.5} dot={{ r: 4 }} />
                          <Line type="monotone" dataKey="collected" name="Payments Collected" stroke="#d69a3a" strokeWidth={2.5} dot={{ r: 4 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </section>

                {/* 5. Revenue Details Table */}
                <section className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Revenue Details Table</h3>
                      <p className="card-subtitle">
                        Excludes cancelled invoices and pending/unverified UPI payments
                      </p>
                    </div>
                  </div>
                  <DataTable
                    columns={[
                      { key: 'invoice_number', label: 'Invoice #', render: (r) => <Link to="/invoices" style={{ color: '#143d28', fontWeight: 700 }}>{r.invoice_number || `INV-${r.id}`}</Link> },
                      { key: 'invoice_date', label: 'Date', render: (r) => formatDate(r.invoice_date) },
                      { key: 'farmer_name', label: 'Farmer' },
                      { key: 'village_name', label: 'Village' },
                      { key: 'equipment_name', label: 'Equipment' },
                      { key: 'total_amount', label: 'Invoice Amount', render: (r) => money(r.total_amount) },
                      { key: 'paid_amount', label: 'Amount Paid', render: (r) => money(r.paid_amount) },
                      { key: 'balance_amount', label: 'Balance', render: (r) => <b>{money(r.balance_amount)}</b> },
                      { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                    ]}
                    rows={rev.invoices || []}
                    emptyTitle="No invoices in selected period"
                  />
                </section>
              </div>
            );
          })()}

          {activeTab === 'expenses' && (() => {
            const catTotals = {
              diesel: 0,
              maintenance: 0,
              spare_parts: 0,
              operator_wages: 0,
              emi: 0,
              other: 0,
            };
            (exp.by_category || []).forEach((c) => {
              const key = String(c.category || '').toLowerCase();
              if (key in catTotals) {
                catTotals[key] = Number(c.amount || 0);
              } else {
                catTotals.other += Number(c.amount || 0);
              }
            });
            const hasExpenseData = (exp.items || []).length > 0;
            const hasCategoryChartData = (exp.by_category || []).some((c) => Number(c.amount || 0) > 0);
            const hasMonthlyChartData = (exp.by_month || []).length > 0;

            return (
              <div className="page" style={{ gap: 18 }}>
                {/* 7 Category Summary Cards */}
                <div className="stats-grid kpis-gradient" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))' }}>
                  <DashboardCard
                    title="Total Expenses"
                    value={money(exp.total)}
                    helper="Operating (excl. EMI principal)"
                    icon={IndianRupee}
                  />
                  <DashboardCard
                    title="Diesel / Fuel"
                    value={money(catTotals.diesel)}
                    helper="Fuel log records"
                    icon={Fuel}
                  />
                  <DashboardCard
                    title="Maintenance"
                    value={money(catTotals.maintenance)}
                    helper="Repairs & servicing"
                    icon={Activity}
                  />
                  <DashboardCard
                    title="Spare Parts"
                    value={money(catTotals.spare_parts)}
                    helper="Parts & replacements"
                    icon={BarChart3}
                  />
                  <DashboardCard
                    title="Operator Wages"
                    value={money(catTotals.operator_wages)}
                    helper="Paid operator wages"
                    icon={CheckCircle2}
                  />
                  <DashboardCard
                    title="EMI Payments"
                    value={money(exp.emi_cash_outflow ?? catTotals.emi)}
                    helper="Loan principal (excl. profit)"
                    icon={CreditCard}
                  />
                  <DashboardCard
                    title="Other Expenses"
                    value={money(catTotals.other)}
                    helper="Permits, insurance & misc."
                    icon={TrendingUp}
                  />
                </div>

                {/* Accounting Rules & Record Action */}
                <section className="card">
                  <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <h3 className="card-title">Accounting Rules &amp; Highlights</h3>
                      <p className="card-subtitle" style={{ marginTop: 4 }}>
                        {report?.formula_notes?.operating_expenses}
                      </p>
                      {exp.highest_category && (
                        <p style={{ fontWeight: 700, color: '#143d28', marginTop: 6, fontSize: 13.5 }}>
                          Highest category: {prettyLabel(exp.highest_category.category)} ({money(exp.highest_category.amount)})
                        </p>
                      )}
                      {Number(exp.emi_cash_outflow ?? 0) > 0 && (
                        <p style={{ color: '#96610a', fontSize: 13.5, marginTop: 4 }}>
                          Loan EMI financing outflow: <b>{money(exp.emi_cash_outflow)}</b> — tracked separately from operating expenses and net profit.
                        </p>
                      )}
                    </div>
                    <Button variant="primary" icon={Plus} onClick={() => setExpOpen(true)}>
                      Record Operational Expense
                    </Button>
                  </div>
                </section>

                {/* Charts: render only when real expense data exists (no empty chart boxes) */}
                {(hasCategoryChartData || hasMonthlyChartData) && (
                  <div className={hasCategoryChartData && hasMonthlyChartData ? 'grid-2' : ''}>
                    {hasCategoryChartData && (
                      <section className="card">
                        <div className="card-body">
                          <h3 className="card-title">Expense Category Breakdown</h3>
                          <ResponsiveContainer width="100%" height={260}>
                            <PieChart>
                              <Pie
                                data={exp.by_category.map((c) => ({ name: prettyLabel(c.category), value: Number(c.amount) }))}
                                dataKey="value"
                                nameKey="name"
                                outerRadius={90}
                                label
                              >
                                {exp.by_category.map((_, idx) => (
                                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip formatter={(v) => money(v)} />
                              <Legend />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}

                    {hasMonthlyChartData && (
                      <section className="card">
                        <div className="card-body">
                          <h3 className="card-title">Monthly Expense Trend</h3>
                          <ResponsiveContainer width="100%" height={260}>
                            <LineChart data={exp.by_month}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                              <XAxis dataKey="month" fontSize={12} />
                              <YAxis fontSize={12} />
                              <Tooltip formatter={(v) => money(v)} />
                              <Legend />
                              <Line type="monotone" dataKey="amount" name="Expenses" stroke="#d69a3a" strokeWidth={2.5} dot={{ r: 4 }} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}
                  </div>
                )}

                {/* Detailed Expense Table */}
                <section className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Detailed Expense Table ({hasExpenseData ? exp.items.length : 0})</h3>
                      <p className="card-subtitle">
                        Operating Total: <b>{money(exp.total)}</b>
                        {Number(exp.emi_cash_outflow ?? 0) > 0 && ` · EMI Principal Outflow (Separate): ${money(exp.emi_cash_outflow)}`}
                      </p>
                    </div>
                  </div>
                  <DataTable
                    columns={[
                      { key: 'expense_date', label: 'Date', render: (r) => formatDate(r.expense_date) },
                      { key: 'equipment_name', label: 'Equipment', render: (r) => r.equipment_name || 'General' },
                      {
                        key: 'category',
                        label: 'Category',
                        render: (r) => (
                          <span>
                            {prettyLabel(r.category)}
                            {r.is_financing && (
                              <span
                                style={{
                                  marginLeft: 6,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: '#96610a',
                                  background: '#fdf1da',
                                  padding: '2px 6px',
                                  borderRadius: 6,
                                }}
                              >
                                Financing
                              </span>
                            )}
                          </span>
                        ),
                      },
                      { key: 'description', label: 'Description', render: (r) => r.description || '—' },
                      { key: 'amount', label: 'Amount', render: (r) => <b>{money(r.amount)}</b> },
                      { key: 'payment_method', label: 'Payment Method', render: (r) => String(r.payment_method || 'cash').replace(/_/g, ' ').toUpperCase() },
                      { key: 'recorded_by_name', label: 'Recorded By', render: (r) => r.recorded_by_name || 'System' },
                    ]}
                    rows={exp.items || []}
                    emptyTitle="No expense records for selected filters"
                  />
                </section>
              </div>
            );
          })()}

          {activeTab === 'profitability' && (() => {
            const profRows = report?.profitability || [];
            const fmtCost = (val) =>
              Number(val || 0) > 0 ? (
                money(val)
              ) : (
                <span style={{ color: '#7a877d' }} title="No cost records logged in selected period">
                  —
                </span>
              );

            return (
              <div className="page" style={{ gap: 18 }}>
                <section className="card">
                  <div className="card-body">
                    <h3 className="card-title">Machine Revenue vs Operating Expenses</h3>
                    <p className="card-subtitle" style={{ marginBottom: 12 }}>
                      Only actual invoiced revenue and logged operating expenses are plotted (loan EMI principal excluded).
                    </p>
                    {profRows.length === 0 ? (
                      <EmptyState title="No profitability data for selected period" />
                    ) : (
                      <ResponsiveContainer width="100%" height={280}>
                        <BarChart data={profRows}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                          <XAxis dataKey="equipment_name" fontSize={12} />
                          <YAxis fontSize={12} />
                          <Tooltip formatter={(v) => money(v)} />
                          <Legend />
                          <Bar dataKey="rental_revenue" name="Rental Revenue" fill="#1f5c39" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="total_operating_expenses" name="Operating Expenses" fill="#d69a3a" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </section>

                <section className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Machine Profitability Comparison</h3>
                      <p className="card-subtitle">
                        Operating Profit = Rental Revenue − (Fuel + Maintenance + Spare Parts + Allocated Operator Wages + Other).
                        {' '}&ldquo;—&rdquo; indicates no cost record logged for this machine in the selected period.
                      </p>
                    </div>
                  </div>
                  <DataTable
                    columns={[
                      { key: 'equipment_name', label: 'Machine Name', render: (r) => <b>{r.equipment_name}</b> },
                      { key: 'jobs_completed', label: 'Completed Jobs' },
                      { key: 'working_hours', label: 'Working Hours' },
                      { key: 'acres_covered', label: 'Acres Covered' },
                      { key: 'rental_revenue', label: 'Rental Revenue', render: (r) => money(r.rental_revenue) },
                      { key: 'fuel_cost', label: 'Fuel Expenses', render: (r) => fmtCost(r.fuel_cost) },
                      { key: 'maintenance_cost', label: 'Maintenance Expenses', render: (r) => fmtCost(r.maintenance_cost) },
                      { key: 'spare_parts_cost', label: 'Spare Parts Expenses', render: (r) => fmtCost(r.spare_parts_cost) },
                      { key: 'operator_wages', label: 'Allocated Operator Wages', render: (r) => fmtCost(r.operator_wages) },
                      {
                        key: 'net_operating_profit',
                        label: 'Operating Profit',
                        render: (r) => (
                          <b style={{ color: Number(r.net_operating_profit) < 0 ? '#a4442f' : '#143d28' }}>
                            {money(r.net_operating_profit)}
                          </b>
                        ),
                      },
                    ]}
                    rows={profRows}
                    emptyTitle="No machine profitability records for selected filters"
                  />
                </section>
              </div>
            );
          })()}

          {activeTab === 'utilization' && (() => {
            const utilMonthly = utilData.by_month || [];
            const maxUtilPct = Math.max(...utilItems.map((u) => Number(u.utilization_pct || 0)), 0);
            const barYMax = maxUtilPct > 10 ? 100 : undefined;

            return (
              <div className="page" style={{ gap: 18 }}>
                {(utilData.highest || utilData.lowest) && (
                  <div className="grid-2">
                    {utilData.highest && (
                      <DashboardCard
                        title="Highest Utilized Machine"
                        value={`${utilData.highest.equipment_name} (${utilData.highest.utilization_pct === null ? 'N/A' : `${utilData.highest.utilization_pct}%`})`}
                        helper={`${utilData.highest.actual_hours} hrs worked · ${utilData.highest.completed_jobs} verified jobs`}
                        icon={TrendingUp}
                      />
                    )}
                    {utilData.lowest && (
                      <DashboardCard
                        title="Lowest Utilized Machine"
                        value={`${utilData.lowest.equipment_name} (${utilData.lowest.utilization_pct === null ? 'N/A' : `${utilData.lowest.utilization_pct}%`})`}
                        helper={`${utilData.lowest.idle_hours} idle hrs`}
                        icon={Activity}
                      />
                    )}
                  </div>
                )}

                <div className={utilMonthly.length > 0 ? 'grid-2' : ''}>
                  <section className="card">
                    <div className="card-body">
                      <h3 className="card-title">Machine-wise Utilization (%)</h3>
                      <p className="card-subtitle" style={{ marginBottom: 12 }}>
                        {report?.formula_notes?.utilization}
                      </p>
                      {utilItems.length === 0 ? (
                        <EmptyState title="No equipment availability records found" />
                      ) : (
                        <ResponsiveContainer width="100%" height={260}>
                          <BarChart data={utilItems}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                            <XAxis dataKey="equipment_name" fontSize={12} />
                            <YAxis domain={[0, barYMax || 'auto']} fontSize={12} tickFormatter={(v) => `${v}%`} />
                            <Tooltip formatter={(v) => (v === null || v === undefined ? 'N/A' : `${v}%`)} />
                            <Bar dataKey="utilization_pct" name="Utilization %" fill="#143d28" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </section>

                  {utilMonthly.length > 0 && (
                    <section className="card">
                      <div className="card-body">
                        <h3 className="card-title">Monthly Utilization Trend</h3>
                        <p className="card-subtitle" style={{ marginBottom: 12 }}>
                          Based on verified operator work logs (10 hr/day operating schedule)
                        </p>
                        <ResponsiveContainer width="100%" height={260}>
                          <LineChart data={utilMonthly}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                            <XAxis dataKey="month" fontSize={12} />
                            <YAxis fontSize={12} tickFormatter={(v) => `${v}%`} />
                            <Tooltip
                              formatter={(v, name) =>
                                name === 'Utilization %' ? (v === null ? 'N/A' : `${v}%`) : `${v} hrs`
                              }
                            />
                            <Legend />
                            <Line type="monotone" dataKey="utilization_pct" name="Utilization %" stroke="#143d28" strokeWidth={2.5} dot={{ r: 4 }} />
                            <Line type="monotone" dataKey="actual_hours" name="Actual Working Hrs" stroke="#d69a3a" strokeWidth={2} dot={{ r: 3 }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </section>
                  )}
                </div>

                <section className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Machine Utilization Details</h3>
                      <p className="card-subtitle">
                        Uses verified operator work logs only and excludes maintenance &amp; breakdown downtime (never assumes 24-hour availability).
                      </p>
                    </div>
                  </div>
                  <DataTable
                    columns={[
                      { key: 'equipment_name', label: 'Machine Name', render: (r) => <b>{r.equipment_name}</b> },
                      {
                        key: 'available_hours',
                        label: 'Available Operating Hours',
                        render: (r) =>
                          r.available_hours > 0 ? (
                            `${r.available_hours} hrs`
                          ) : (
                            <span style={{ color: '#96610a' }} title="Missing availability record or full period in downtime">
                              N/A
                            </span>
                          ),
                      },
                      { key: 'actual_hours', label: 'Actual Working Hours', render: (r) => `${r.actual_hours} hrs` },
                      { key: 'idle_hours', label: 'Idle Hours', render: (r) => `${r.idle_hours} hrs` },
                      { key: 'maintenance_hours', label: 'Maintenance Downtime', render: (r) => `${r.maintenance_hours} hrs` },
                      { key: 'breakdown_hours', label: 'Breakdown Downtime', render: (r) => `${r.breakdown_hours} hrs` },
                      { key: 'completed_jobs', label: 'Completed Jobs' },
                      { key: 'acres_covered', label: 'Acres Covered' },
                      {
                        key: 'utilization_pct',
                        label: 'Utilization Percentage',
                        render: (r) =>
                          r.utilization_pct === null || r.available_hours <= 0 ? (
                            <span style={{ color: '#96610a', fontWeight: 600 }} title="Availability data missing or machine under full downtime">
                              N/A
                            </span>
                          ) : (
                            <b>{r.utilization_pct}%</b>
                          ),
                      },
                    ]}
                    rows={utilItems}
                    emptyTitle="No utilization records for selected filters"
                  />
                </section>
              </div>
            );
          })()}

          {activeTab === 'dues' && (() => {
            const villageDues = dues.by_village || [];
            const farmerDues = dues.by_farmer || [];
            const hasVillageChart = villageDues.length > 0;
            const hasFarmerChart = farmerDues.length > 0;
            const getFarmerStatus = (r) => {
              if (Number(r.days_overdue || 0) > 0 || Number(r.overdue_amount || 0) > 0) return 'overdue';
              if (Number(r.total_paid || 0) > 0) return 'partial';
              return 'unpaid';
            };

            return (
              <div className="page" style={{ gap: 18 }}>
                {/* 5 Summary KPI Cards */}
                <div className="stats-grid kpis-gradient" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                  <DashboardCard
                    title="Total Outstanding"
                    value={money(s.outstanding_dues)}
                    helper="Actual invoice balances"
                    icon={IndianRupee}
                  />
                  <DashboardCard
                    title="Farmers with Dues"
                    value={farmerDues.length}
                    helper="Pending farmer accounts"
                    icon={Activity}
                  />
                  <DashboardCard
                    title="Total Overdue"
                    value={money(dues.total_overdue)}
                    helper="Past invoice due date"
                    icon={CreditCard}
                  />
                  <DashboardCard
                    title="Unpaid Invoices"
                    value={s.unpaid_invoice_count ?? 0}
                    helper="No payment recorded"
                    icon={BarChart3}
                  />
                  <DashboardCard
                    title="Partially Paid"
                    value={s.partial_invoice_count ?? 0}
                    helper="Balance remaining"
                    icon={CheckCircle2}
                  />
                </div>

                {/* Charts (rendered only when data exists) */}
                {(hasVillageChart || hasFarmerChart) && (
                  <div className={hasVillageChart && hasFarmerChart ? 'grid-2' : ''}>
                    {hasVillageChart && (
                      <section className="card">
                        <div className="card-body">
                          <h3 className="card-title">Village-wise Outstanding Dues</h3>
                          <ResponsiveContainer width="100%" height={260}>
                            <BarChart data={villageDues.map((v) => ({ name: v.village_name, amount: Number(v.outstanding_amount || 0) }))}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                              <XAxis dataKey="name" fontSize={12} />
                              <YAxis fontSize={12} />
                              <Tooltip formatter={(v) => money(v)} />
                              <Bar dataKey="amount" name="Outstanding" fill="#d69a3a" radius={[6, 6, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}
                    {hasFarmerChart && (
                      <section className="card">
                        <div className="card-body">
                          <h3 className="card-title">Farmer-wise Outstanding Dues</h3>
                          <ResponsiveContainer width="100%" height={260}>
                            <BarChart data={farmerDues.slice(0, 10).map((f) => ({ name: f.farmer_name, amount: Number(f.outstanding_balance || 0) }))}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                              <XAxis dataKey="name" fontSize={12} />
                              <YAxis fontSize={12} />
                              <Tooltip formatter={(v) => money(v)} />
                              <Bar dataKey="amount" name="Outstanding" fill="#143d28" radius={[6, 6, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}
                  </div>
                )}

                {/* Farmer-wise Outstanding Dues Table */}
                <section className="card">
                  <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <h3 className="card-title">Farmer-wise Outstanding Dues ({filteredFarmerDues.length})</h3>
                      <p className="card-subtitle">
                        Read-only summary from active invoices (excludes cancelled invoices). Manage collections in Payments.
                      </p>
                    </div>
                    <div className="filter-bar" style={{ flexWrap: 'wrap' }}>
                      <InputField
                        name="duesSearch"
                        placeholder="Search farmer, mobile or village..."
                        value={duesSearch}
                        onChange={(e) => setDuesSearch(e.target.value)}
                      />
                      <InputField
                        name="duesSort"
                        as="select"
                        options={[
                          { value: 'balance_desc', label: 'Sort: Highest Balance' },
                          { value: 'overdue_desc', label: 'Sort: Most Overdue' },
                          { value: 'due_date_asc', label: 'Sort: Earliest Due Date' },
                          { value: 'name_asc', label: 'Sort: Farmer Name (A–Z)' },
                        ]}
                        value={duesSort}
                        onChange={(e) => setDuesSort(e.target.value)}
                      />
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                        <input
                          type="checkbox"
                          checked={duesOverdueOnly}
                          onChange={(e) => setDuesOverdueOnly(e.target.checked)}
                        />
                        Overdue only
                      </label>
                      <Link to="/farmers" className="btn btn-outline btn-sm">
                        Farmers
                      </Link>
                      <Link to="/payments" className="btn btn-primary btn-sm">
                        Go to Payments
                      </Link>
                    </div>
                  </div>
                  <DataTable
                    columns={[
                      {
                        key: 'farmer_name',
                        label: 'Farmer Name',
                        render: (r) => (
                          <Link to="/farmers" style={{ color: '#143d28', fontWeight: 700 }}>
                            {r.farmer_name}
                          </Link>
                        ),
                      },
                      { key: 'mobile_number', label: 'Mobile', render: (r) => r.mobile_number || '—' },
                      { key: 'village_name', label: 'Village' },
                      { key: 'total_invoiced', label: 'Total Invoiced', render: (r) => money(r.total_invoiced) },
                      { key: 'total_paid', label: 'Total Paid', render: (r) => money(r.total_paid) },
                      { key: 'outstanding_balance', label: 'Outstanding Balance', render: (r) => <b>{money(r.outstanding_balance)}</b> },
                      { key: 'due_date', label: 'Due Date', render: (r) => formatDate(r.due_date) },
                      {
                        key: 'days_overdue',
                        label: 'Days Overdue',
                        render: (r) =>
                          Number(r.days_overdue || 0) > 0 ? (
                            <b style={{ color: '#a4442f' }}>{r.days_overdue}d</b>
                          ) : (
                            '—'
                          ),
                      },
                      { key: 'payment_status', label: 'Payment Status', render: (r) => <StatusBadge status={getFarmerStatus(r)} /> },
                    ]}
                    rows={filteredFarmerDues}
                    emptyTitle="No outstanding farmer dues"
                  />
                </section>

                {/* Village-wise Summary & Overdue Invoices */}
                <div className="grid-2">
                  <section className="card">
                    <div className="card-header"><h3 className="card-title">Village-wise Breakdown</h3></div>
                    <DataTable
                      columns={[
                        { key: 'village_name', label: 'Village' },
                        { key: 'pending_invoices', label: 'Pending' },
                        { key: 'overdue_amount', label: 'Overdue', render: (r) => money(r.overdue_amount) },
                        { key: 'outstanding_amount', label: 'Balance', render: (r) => <b>{money(r.outstanding_amount)}</b> },
                      ]}
                      rows={villageDues}
                      emptyTitle="No village dues"
                    />
                  </section>
                  <section className="card">
                    <div className="card-header"><h3 className="card-title">Overdue Invoices ({(dues.overdue_invoices || []).length})</h3></div>
                    <DataTable
                      columns={[
                        { key: 'invoice_number', label: 'Invoice #' },
                        { key: 'farmer_name', label: 'Farmer' },
                        { key: 'due_date', label: 'Due Date', render: (r) => formatDate(r.due_date) },
                        { key: 'balance_amount', label: 'Balance', render: (r) => <b>{money(r.balance_amount)}</b> },
                      ]}
                      rows={dues.overdue_invoices || []}
                      emptyTitle="No overdue invoices"
                    />
                  </section>
                </div>
              </div>
            );
          })()}

          {activeTab === 'wages' && (() => {
            const wageRows = report?.operator_wages || [];
            const wageMonthly = report?.wages_by_month || [];
            const totalEarned = wageRows.reduce((sum, r) => sum + Number(r.total_earned || 0), 0);
            const totalPaid = wageRows.reduce((sum, r) => sum + Number(r.amount_paid || 0), 0);
            const totalPending = wageRows.reduce((sum, r) => sum + Number(r.payable || 0), 0);
            const totalJobs = wageRows.reduce((sum, r) => sum + Number(r.completed_jobs || 0), 0);
            const paidVsPendingData = [
              { name: 'Wages Paid', value: totalPaid },
              { name: 'Pending Wages', value: totalPending },
            ].filter((d) => d.value > 0);

            return (
              <div className="page" style={{ gap: 18 }}>
                {/* Summary KPI Cards */}
                <div className="stats-grid kpis-gradient" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))' }}>
                  <DashboardCard
                    title="Total Wages Earned"
                    value={money(totalEarned)}
                    helper="Verified hours × applicable rate"
                    icon={IndianRupee}
                  />
                  <DashboardCard
                    title="Wages Paid"
                    value={money(totalPaid)}
                    helper="Actual payment records only"
                    icon={CheckCircle2}
                  />
                  <DashboardCard
                    title="Pending Wages"
                    value={money(totalPending)}
                    helper="Not auto-marked as paid"
                    icon={CreditCard}
                  />
                  <DashboardCard
                    title="Completed Jobs"
                    value={totalJobs}
                    helper="Farmer-verified work logs"
                    icon={BarChart3}
                  />
                </div>

                {/* Operator-wise Comparison & Paid vs Pending Charts */}
                {(wageRows.length > 0 || paidVsPendingData.length > 0) && (
                  <div className={wageRows.length > 0 && paidVsPendingData.length > 0 ? 'grid-2' : ''}>
                    {wageRows.length > 0 && (
                      <section className="card">
                        <div className="card-body">
                          <h3 className="card-title">Operator-wise Wage Comparison</h3>
                          <ResponsiveContainer width="100%" height={260}>
                            <BarChart data={wageRows}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                              <XAxis dataKey="operator_name" fontSize={12} />
                              <YAxis fontSize={12} />
                              <Tooltip formatter={(v) => money(v)} />
                              <Legend />
                              <Bar dataKey="total_earned" name="Wages Earned" fill="#143d28" radius={[6, 6, 0, 0]} />
                              <Bar dataKey="amount_paid" name="Wages Paid" fill="#4d8a64" radius={[6, 6, 0, 0]} />
                              <Bar dataKey="payable" name="Pending Wages" fill="#d69a3a" radius={[6, 6, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}

                    {paidVsPendingData.length > 0 && (
                      <section className="card">
                        <div className="card-body">
                          <h3 className="card-title">Paid vs Pending Wages</h3>
                          <ResponsiveContainer width="100%" height={260}>
                            <PieChart>
                              <Pie
                                data={paidVsPendingData}
                                dataKey="value"
                                nameKey="name"
                                outerRadius={90}
                                label
                              >
                                {paidVsPendingData.map((entry, idx) => (
                                  <Cell key={idx} fill={entry.name === 'Wages Paid' ? '#1f5c39' : '#d69a3a'} />
                                ))}
                              </Pie>
                              <Tooltip formatter={(v) => money(v)} />
                              <Legend />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}
                  </div>
                )}

                {/* Monthly Wage Payout Trend (renders only when real payouts exist) */}
                {wageMonthly.length > 0 && (
                  <section className="card">
                    <div className="card-body">
                      <h3 className="card-title">Monthly Wage Trend</h3>
                      <ResponsiveContainer width="100%" height={240}>
                        <LineChart data={wageMonthly}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                          <XAxis dataKey="month" fontSize={12} />
                          <YAxis fontSize={12} />
                          <Tooltip formatter={(v) => money(v)} />
                          <Legend />
                          <Line type="monotone" dataKey="wages" name="Wages Paid" stroke="#143d28" strokeWidth={2.5} dot={{ r: 4 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </section>
                )}

                {/* Operator Wages Summary Table */}
                <section className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Operator Wages Summary (Verified Hours)</h3>
                      <p className="card-subtitle">
                        Wages Earned = Verified Working Hours × Applicable Hourly Wage. Wages remain pending until an actual payout is recorded.
                      </p>
                    </div>
                  </div>
                  <DataTable
                    columns={[
                      { key: 'operator_name', label: 'Operator Name', render: (r) => <b>{r.operator_name}</b> },
                      { key: 'working_hours', label: 'Verified Working Hours', render: (r) => `${r.working_hours} hrs` },
                      { key: 'hourly_wage', label: 'Applicable Hourly Wage', render: (r) => money(r.hourly_wage) },
                      { key: 'total_earned', label: 'Total Wages Earned', render: (r) => money(r.total_earned) },
                      { key: 'amount_paid', label: 'Wages Paid', render: (r) => money(r.amount_paid) },
                      {
                        key: 'payable',
                        label: 'Pending Wages',
                        render: (r) => (
                          <b style={{ color: Number(r.payable || 0) > 0 ? '#96610a' : '#143d28' }}>
                            {money(r.payable)}
                          </b>
                        ),
                      },
                      { key: 'completed_jobs', label: 'Completed Jobs' },
                    ]}
                    rows={wageRows}
                    emptyTitle="No verified operator wage records for selected period"
                  />
                </section>
                <OperatorWagesPanel />
              </div>
            );
          })()}

          {activeTab === 'subsidies' && (() => {
            const subsidyList = report?.subsidies || [];
            const loanRows = report?.loans || [];

            // Separate subsidy totals (expected vs approved vs received; never counted as revenue)
            const totalExpectedSubsidy = subsidyList.reduce((sum, r) => sum + Number(r.expected_subsidy || 0), 0);
            const totalApprovedSubsidy = subsidyList.reduce((sum, r) => sum + Number(r.approved_amount || 0), 0);
            const totalReceivedSubsidy = subsidyList.reduce((sum, r) => sum + Number(r.amount_received || 0), 0);
            const totalRemainingSubsidy = subsidyList.reduce((sum, r) => sum + Number(r.remaining_expected || 0), 0);

            const subStatusMap = new Map();
            subsidyList.forEach((r) => {
              const st = prettyLabel(r.status || 'submitted');
              subStatusMap.set(st, (subStatusMap.get(st) || 0) + Number(r.expected_subsidy || 0));
            });
            const subsidyStatusChart = Array.from(subStatusMap.entries()).map(([name, value]) => ({ name, value }));

            // Group EMI installments by equipment/loan reference
            const loanMap = new Map();
            loanRows.forEach((em) => {
              const key = `${em.equipment_id || em.equipment_name}-${em.loan_reference || em.lender_name || 'default'}`;
              const group = loanMap.get(key) || {
                key,
                lender_name: em.lender_name || '—',
                equipment_name: em.equipment_name || '—',
                loan_reference: em.loan_reference || '—',
                original_loan_amount: Number(em.original_loan_amount || 0),
                monthly_emi: Number(em.emi_amount || 0),
                paid_installments: 0,
                pending_installments: 0,
                paid_amount: 0,
                pending_amount: 0,
                principal_paid: 0,
                interest_paid: 0,
                next_due_date: null,
              };
              const amt = Number(em.emi_amount || 0);
              const isPaid = String(em.status || '').toLowerCase() === 'paid';
              if (isPaid) {
                group.paid_installments += 1;
                group.paid_amount += amt;
                group.principal_paid += Number(em.principal_amount || 0);
                group.interest_paid += Number(em.interest_amount || 0);
              } else {
                group.pending_installments += 1;
                group.pending_amount += amt;
                if (em.due_date && (!group.next_due_date || String(em.due_date) < String(group.next_due_date))) {
                  group.next_due_date = em.due_date;
                }
              }
              if (Number(em.original_loan_amount || 0) > group.original_loan_amount) {
                group.original_loan_amount = Number(em.original_loan_amount);
              }
              loanMap.set(key, group);
            });
            const loanSummaries = Array.from(loanMap.values());
            const totalOriginalLoan = loanSummaries.reduce((sum, l) => sum + l.original_loan_amount, 0);
            const totalEmiPaidAmt = loanSummaries.reduce((sum, l) => sum + l.paid_amount, 0);
            const totalEmiPendingAmt = loanSummaries.reduce((sum, l) => sum + l.pending_amount, 0);
            const totalPrincipalPaid = loanSummaries.reduce((sum, l) => sum + l.principal_paid, 0);
            const totalInterestPaid = loanSummaries.reduce((sum, l) => sum + l.interest_paid, 0);
            const emiChartData = [
              { name: 'Paid EMIs', amount: totalEmiPaidAmt },
              { name: 'Pending EMIs', amount: totalEmiPendingAmt },
            ].filter((d) => d.amount > 0);

            return (
              <div className="page" style={{ gap: 18 }}>
                {/* Subsidy Summary KPI Strip */}
                <div className="stats-grid kpis-gradient" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))' }}>
                  <DashboardCard
                    title="Expected Subsidy"
                    value={money(totalExpectedSubsidy)}
                    helper="Never counted as revenue"
                    icon={IndianRupee}
                  />
                  <DashboardCard
                    title="Approved Amount"
                    value={money(totalApprovedSubsidy)}
                    helper="Sanctioned by authority"
                    icon={CheckCircle2}
                  />
                  <DashboardCard
                    title="Amount Received"
                    value={money(totalReceivedSubsidy)}
                    helper="Actual disbursed subsidy"
                    icon={TrendingUp}
                  />
                  <DashboardCard
                    title="Remaining Amount"
                    value={money(totalRemainingSubsidy)}
                    helper="Expected minus received"
                    icon={CreditCard}
                  />
                </div>

                {/* Charts (render only when real records exist) */}
                {(subsidyStatusChart.length > 0 || emiChartData.length > 0) && (
                  <div className={subsidyStatusChart.length > 0 && emiChartData.length > 0 ? 'grid-2' : ''}>
                    {subsidyStatusChart.length > 0 && (
                      <section className="card">
                        <div className="card-body">
                          <h3 className="card-title">Subsidy Status Breakdown</h3>
                          <ResponsiveContainer width="100%" height={240}>
                            <PieChart>
                              <Pie data={subsidyStatusChart} dataKey="value" nameKey="name" outerRadius={85} label>
                                {subsidyStatusChart.map((_, idx) => (
                                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip formatter={(v) => money(v)} />
                              <Legend />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}

                    {emiChartData.length > 0 && (
                      <section className="card">
                        <div className="card-body">
                          <h3 className="card-title">EMI Payment Status</h3>
                          <ResponsiveContainer width="100%" height={240}>
                            <BarChart data={emiChartData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e5eae4" />
                              <XAxis dataKey="name" fontSize={12} />
                              <YAxis fontSize={12} />
                              <Tooltip formatter={(v) => money(v)} />
                              <Bar dataKey="amount" name="EMI Amount" fill="#143d28" radius={[6, 6, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}
                  </div>
                )}

                {/* Subsidy Section Table */}
                <section className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Harvester Subsidy Tracking (40% Default)</h3>
                      <p className="card-subtitle">
                        {report?.formula_notes?.subsidy || 'Expected, approved, and received subsidy amounts are tracked separately and never counted as collected revenue.'}
                      </p>
                    </div>
                  </div>
                  <DataTable
                    columns={[
                      { key: 'equipment_name', label: 'Harvester', render: (r) => <b>{r.equipment_name}</b> },
                      { key: 'purchase_amount', label: 'Purchase Cost', render: (r) => money(r.purchase_amount) },
                      { key: 'subsidy_percentage', label: 'Subsidy %', render: (r) => `${r.subsidy_percentage}%` },
                      { key: 'expected_subsidy', label: 'Expected Subsidy', render: (r) => money(r.expected_subsidy) },
                      { key: 'application_reference', label: 'Application Ref', render: (r) => r.application_reference || '—' },
                      { key: 'claim_date', label: 'Application Date', render: (r) => formatDate(r.claim_date) },
                      { key: 'status', label: 'Application Status', render: (r) => <StatusBadge status={r.status} /> },
                      { key: 'approved_amount', label: 'Approved Amount', render: (r) => money(r.approved_amount) },
                      { key: 'amount_received', label: 'Amount Received', render: (r) => money(r.amount_received) },
                      { key: 'remaining_expected', label: 'Remaining Amount', render: (r) => <b>{money(r.remaining_expected)}</b> },
                    ]}
                    rows={subsidyList}
                    emptyTitle="No subsidy claims recorded yet — use the form below to add a real claim"
                  />
                </section>

                {/* EMI Loan Summary Section */}
                <section className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Equipment Loans &amp; EMI Summary</h3>
                      <p className="card-subtitle">
                        Original Loans: {money(totalOriginalLoan)} · Paid Principal: {money(totalPrincipalPaid)} · Paid Interest: {money(totalInterestPaid)} (kept separate from operating profit)
                      </p>
                    </div>
                  </div>
                  <DataTable
                    columns={[
                      { key: 'lender_name', label: 'Lender Name', render: (r) => <b>{r.lender_name}</b> },
                      {
                        key: 'equipment_name',
                        label: 'Equipment / Loan Ref',
                        render: (r) => `${r.equipment_name}${r.loan_reference && r.loan_reference !== '—' ? ` (${r.loan_reference})` : ''}`,
                      },
                      { key: 'original_loan_amount', label: 'Original Loan Amount', render: (r) => (r.original_loan_amount > 0 ? money(r.original_loan_amount) : '—') },
                      { key: 'monthly_emi', label: 'Monthly EMI', render: (r) => money(r.monthly_emi) },
                      { key: 'paid_installments', label: 'Paid Installments' },
                      { key: 'pending_installments', label: 'Pending Installments' },
                      { key: 'next_due_date', label: 'Next Due Date', render: (r) => formatDate(r.next_due_date) },
                      { key: 'pending_amount', label: 'Outstanding Loan Balance', render: (r) => <b>{money(r.pending_amount)}</b> },
                    ]}
                    rows={loanSummaries}
                    emptyTitle="No loan or EMI schedules recorded yet — use the EMI panel below to add real records"
                  />
                </section>

                {/* EMI Payment History (Principal & Interest Separate) */}
                {loanRows.length > 0 && (
                  <section className="card">
                    <div className="card-header">
                      <div>
                        <h3 className="card-title">EMI Payment History ({loanRows.length})</h3>
                        <p className="card-subtitle">Principal and interest are displayed separately wherever recorded.</p>
                      </div>
                    </div>
                    <DataTable
                      columns={[
                        { key: 'equipment_name', label: 'Equipment' },
                        { key: 'lender_name', label: 'Lender', render: (r) => r.lender_name || '—' },
                        { key: 'due_date', label: 'Due Date', render: (r) => formatDate(r.due_date) },
                        { key: 'paid_date', label: 'Paid Date', render: (r) => formatDate(r.paid_date) },
                        { key: 'emi_amount', label: 'EMI Amount', render: (r) => money(r.emi_amount) },
                        { key: 'principal_amount', label: 'Principal', render: (r) => (Number(r.principal_amount || 0) > 0 ? money(r.principal_amount) : '—') },
                        { key: 'interest_amount', label: 'Interest', render: (r) => (Number(r.interest_amount || 0) > 0 ? money(r.interest_amount) : '—') },
                        { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status || 'pending'} /> },
                      ]}
                      rows={loanRows}
                      emptyTitle="No EMI payment history"
                    />
                  </section>
                )}

                <SubsidyPanel />
                <EmiPanel />
              </div>
            );
          })()}
        </>
      )}

      {/* Record Operational Expense Modal */}
      <Modal
        isOpen={expOpen}
        title="Record Operational Expense"
        subtitle="Log spare parts, permits, insurance, or other non-duplicated expenses."
        onClose={() => !savingExp && setExpOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setExpOpen(false)} disabled={savingExp}>
              Cancel
            </Button>
            <Button type="submit" form="add-expense-form" variant="primary" disabled={savingExp}>
              {savingExp ? 'Saving...' : 'Save Expense'}
            </Button>
          </>
        }
      >
        <form id="add-expense-form" onSubmit={handleSaveExpense} noValidate>
          {expError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={expError} onClose={() => setExpError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Category *"
              name="exp_category"
              as="select"
              options={EXPENSE_CATEGORIES}
              value={expForm.category}
              onChange={(e) => setExpForm((p) => ({ ...p, category: e.target.value }))}
              disabled={savingExp}
            />
            <InputField
              label="Amount (₹) *"
              name="exp_amount"
              type="number"
              min="0.01"
              step="0.01"
              value={expForm.amount}
              onChange={(e) => setExpForm((p) => ({ ...p, amount: e.target.value }))}
              disabled={savingExp}
            />
            <InputField
              label="Expense Date *"
              name="exp_date"
              type="date"
              value={expForm.expense_date}
              onChange={(e) => setExpForm((p) => ({ ...p, expense_date: e.target.value }))}
              disabled={savingExp}
            />
            <InputField
              label="Related Machine (Optional)"
              name="exp_eq"
              as="select"
              placeholder="General / None"
              options={equipmentList.map((e) => ({ value: String(e.id), label: e.name }))}
              value={expForm.equipment_id}
              onChange={(e) => setExpForm((p) => ({ ...p, equipment_id: e.target.value }))}
              disabled={savingExp}
            />
            <InputField
              label="Payment Method *"
              name="exp_method"
              as="select"
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'upi', label: 'UPI' },
                { value: 'bank_transfer', label: 'Bank Transfer' },
              ]}
              value={expForm.payment_method || 'cash'}
              onChange={(e) => setExpForm((p) => ({ ...p, payment_method: e.target.value }))}
              disabled={savingExp}
            />
            <InputField
              label="Description *"
              name="exp_desc"
              as="textarea"
              value={expForm.description}
              onChange={(e) => setExpForm((p) => ({ ...p, description: e.target.value }))}
              fullWidth
              disabled={savingExp}
            />
            <InputField
              label="Receipt / Proof URL (Optional)"
              name="exp_attach"
              value={expForm.attachment_url}
              onChange={(e) => setExpForm((p) => ({ ...p, attachment_url: e.target.value }))}
              fullWidth
              disabled={savingExp}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
