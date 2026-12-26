import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  FileText,
  Fuel,
  HardHat,
  IndianRupee,
  MapPin,
  RefreshCw,
  Share2,
  Timer,
  Tractor,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DashboardCard from '../components/DashboardCard';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Loading from '../components/Loading';
import StatusBadge from '../components/StatusBadge';
import { EmptyState, ErrorBanner, SuccessBanner } from '../components/StateMessage';
import VoiceBookingsSection from '../components/VoiceBookingsSection';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { dashboardApi, schedulingApi } from '../services/api';
import loginSunrise from '../assets/login-sunrise.jpg';

function money(val) {
  if (val === undefined || val === null || val === '') return '—';
  const num = Number(val);
  return Number.isNaN(num) ? '—' : `₹${num.toLocaleString('en-IN')}`;
}

function shortMoney(n) {
  const num = Number(n ?? 0);
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(1)}K`;
  return `₹${num}`;
}

function NonFinancialHome({ role, name }) {
  const isOperator = role === ROLES.OPERATOR;
  const isManager = role === ROLES.MANAGER;
  return (
    <div className="page">
      <PageHeader
        title={`Welcome, ${name || 'User'}`}
        description={
          isManager
            ? 'Manage farmers, villages, equipment, bookings, scheduling, billing, and payments.'
            : isOperator
            ? 'Access your assigned jobs, schedule, and work tracking.'
            : 'View your bookings and confirm completed jobs.'
        }
      />
      <div className="grid-2">
        <DashboardCard
          title={isOperator ? 'Assigned Jobs' : isManager ? 'Bookings' : 'My Bookings'}
          value={<Link to="/bookings" className="btn btn-secondary btn-sm">Open</Link>}
          helper="View active and upcoming bookings"
          icon={CalendarDays}
        />
        <DashboardCard
          title={isOperator ? 'Work Tracking' : isManager ? 'Work Tracking' : 'Work Confirmations'}
          value={<Link to="/work-tracking" className="btn btn-secondary btn-sm">Open</Link>}
          helper={
            isOperator
              ? 'Log meter readings, hours, and completed area'
              : 'Review and confirm completed jobs'
          }
          icon={Timer}
        />
        {isManager && (
          <>
            <DashboardCard
              title="Invoices"
              value={<Link to="/invoices" className="btn btn-secondary btn-sm">Open</Link>}
              helper="Generate and print billing statements"
              icon={FileText}
            />
            <DashboardCard
              title="Payments"
              value={<Link to="/payments" className="btn btn-secondary btn-sm">Open</Link>}
              helper="Record collections and check dues"
              icon={CreditCard}
            />
          </>
        )}
      </div>
      {isManager && <VoiceBookingsSection />}
    </div>
  );
}

export default function Dashboard() {
  const { role, user } = useAuth();
  // Backend /api/v1/reports/dashboard is restricted to admin (owner).
  const isAuthorized = role === ROLES.ADMIN;

  const [season, setSeason] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [data, setData] = useState(null);
  const [operatorPool, setOperatorPool] = useState(null);
  const [fleetSummary, setFleetSummary] = useState([]);
  const [loading, setLoading] = useState(isAuthorized);
  const [error, setError] = useState('');
  const [shareMsg, setShareMsg] = useState('');

  const buildParams = useCallback(() => {
    const params = {};
    if (season) params.season = season;
    // Backend requires both from_date and to_date together when filtering a period.
    if (fromDate && toDate) {
      params.from_date = fromDate;
      params.to_date = toDate;
    }
    return params;
  }, [season, fromDate, toDate]);

  const loadDashboard = useCallback(async () => {
    if (!isAuthorized) return;
    if ((fromDate && !toDate) || (!fromDate && toDate)) {
      setError('Select both From Date and To Date to filter by season period.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [result, opPool, fleet] = await Promise.all([
        dashboardApi.getOwnerDashboard(buildParams()),
        schedulingApi.getOperatorsSummary().catch(() => null),
        schedulingApi.getFleetSummary().catch(() => []),
      ]);
      setData(result || null);
      if (opPool) setOperatorPool(opPool);
      setFleetSummary(fleet);
    } catch (err) {
      setError(err?.message || 'Failed to load dashboard metrics.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, fromDate, toDate, buildParams]);

  useEffect(() => {
    if (!isAuthorized) return;
    if ((fromDate && !toDate) || (!fromDate && toDate)) return;
    let active = true;
    Promise.all([
      dashboardApi.getOwnerDashboard(buildParams()),
      schedulingApi.getOperatorsSummary().catch(() => null),
      schedulingApi.getFleetSummary().catch(() => []),
    ])
      .then(([result, opPool, fleet]) => {
        if (!active) return;
        setData(result || null);
        if (opPool) setOperatorPool(opPool);
        setFleetSummary(fleet);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load dashboard metrics.');
        setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthorized, fromDate, toDate, buildParams]);

  // Never render financial owner dashboard info for non-admin roles
  if (!isAuthorized) {
    return <NonFinancialHome role={role} name={user?.name} />;
  }

  const headline = data?.headline || data?.summary || {};
  const availabilityRows = Array.isArray(data?.current_equipment_availability)
    ? data.current_equipment_availability
    : [];
  const totalEquipment = availabilityRows.length
    ? availabilityRows.reduce((s, r) => s + Number(r.equipment_count ?? 0), 0)
    : headline.total_equipment;
  const availableEquipment = availabilityRows.length
    ? availabilityRows
        .filter((r) => String(r.status).toLowerCase() === 'available')
        .reduce((s, r) => s + Number(r.equipment_count ?? 0), 0)
    : headline.equipment_available;
  const maintenanceEquipment = availabilityRows.length
    ? availabilityRows
        .filter((r) => String(r.status).toLowerCase() === 'maintenance')
        .reduce((s, r) => s + Number(r.equipment_count ?? 0), 0)
    : headline.equipment_under_maintenance;

  const summary = {
    income_today: headline.income_today,
    income_this_week: headline.income_this_week,
    income_this_season: headline.income_this_season,
    outstanding_dues: headline.total_outstanding ?? headline.outstanding_dues,
    total_equipment: totalEquipment,
    equipment_available: availableEquipment,
    equipment_under_maintenance: maintenanceEquipment,
  };

  const incomeByMachine = (Array.isArray(data?.income_by_machine) ? data.income_by_machine : []).map(
    (item) => ({
      ...item,
      equipment_name: item.equipment_name || item.name,
      income: Number(item.income ?? 0),
    })
  );
  const villageDues = (
    Array.isArray(data?.village_outstanding_dues) ? data.village_outstanding_dues : []
  ).map((item) => ({
    ...item,
    village_name: item.village_name || item.name,
  }));
  const collections = Array.isArray(data?.cash_vs_upi_collections)
    ? data.cash_vs_upi_collections.map((row) => ({
        label: String(row.payment_method || '').toUpperCase(),
        value: Number(row.amount ?? 0),
      }))
    : Array.isArray(data?.cash_vs_upi)
    ? data.cash_vs_upi
    : data?.collections
    ? [
        { label: 'UPI', value: Number(data.collections.upi ?? 0) },
        { label: 'Cash', value: Number(data.collections.cash ?? 0) },
      ]
    : [];
  const fuelTotal = Array.isArray(data?.fuel_expenses_by_machine)
    ? data.fuel_expenses_by_machine.reduce((s, r) => s + Number(r.fuel_expense ?? 0), 0)
    : data?.expenses?.fuel_expenses;
  const maintTotal = Array.isArray(data?.maintenance_expenses_by_machine)
    ? data.maintenance_expenses_by_machine.reduce(
        (s, r) => s + Number(r.maintenance_expense ?? 0),
        0
      )
    : data?.expenses?.maintenance_expenses;
  const wagesTotal = Array.isArray(data?.operator_wages)
    ? data.operator_wages.reduce((s, r) => s + Number(r.amount ?? 0), 0)
    : data?.expenses?.operator_wages;
  const expenses = {
    fuel_expenses: fuelTotal,
    maintenance_expenses: maintTotal,
    operator_wages: wagesTotal,
  };
  const subsidyClaims = Array.isArray(data?.subsidy_claim_status)
    ? data.subsidy_claim_status.map((row) => ({
        ...row,
        equipment_name: `${row.claim_count ?? 0} claim(s)`,
        claim_status: row.status,
      }))
    : Array.isArray(data?.subsidy_claims)
    ? data.subsidy_claims
    : [];

  const idleMachines = Array.isArray(data?.machine_idle_time) ? data.machine_idle_time : [];
  const upcomingMaint = Array.isArray(data?.upcoming_maintenance) ? data.upcoming_maintenance : [];

  const exportCsv = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Period', `${data?.period?.from_date || ''} to ${data?.period?.to_date || ''}`],
      ['Income Today', summary.income_today ?? 0],
      ['Income This Week', summary.income_this_week ?? 0],
      ['Income This Season', summary.income_this_season ?? 0],
      ['Outstanding Dues', summary.outstanding_dues ?? 0],
      ['Fuel Expenses', expenses.fuel_expenses ?? 0],
      ['Maintenance Expenses', expenses.maintenance_expenses ?? 0],
      ['Operator Wages', expenses.operator_wages ?? 0],
      [],
      ['Machine', 'Income'],
      ...incomeByMachine.map((m) => [m.equipment_name, m.income]),
      [],
      ['Village', 'Outstanding Dues'],
      ...villageDues.map((v) => [v.village_name, v.outstanding_amount]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dharti-report-${data?.period?.from_date || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareSummary = async () => {
    const text = `Dharti Agri Rentals Report (${data?.period?.from_date || ''} to ${data?.period?.to_date || ''})\nIncome Today: ${money(summary.income_today)}\nIncome This Week: ${money(summary.income_this_week)}\nIncome This Season: ${money(summary.income_this_season)}\nOutstanding Dues: ${money(summary.outstanding_dues)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Dharti Agri Report', text });
      } else {
        await navigator.clipboard.writeText(text);
        setShareMsg('Dashboard summary copied to clipboard.');
      }
    } catch {
      // User cancelled share dialog
    }
  };

  // Collections donut math
  const upiItem = collections.find((c) => String(c.label).toLowerCase() === 'upi');
  const cashItem = collections.find((c) => String(c.label).toLowerCase() === 'cash');
  const upiVal = Number(upiItem?.value ?? 0);
  const cashVal = Number(cashItem?.value ?? 0);
  const totalCollected = upiVal + cashVal;
  const upiPct = totalCollected > 0 ? (upiVal / totalCollected) * 100 : 0;

  // Village dues total
  const totalVillageDues = villageDues.reduce(
    (sum, v) => sum + Number(v.outstanding_amount ?? 0),
    0
  );

  // Expenses list
  const expenseItems = [
    { label: 'Fuel expenses', value: Number(expenses.fuel_expenses ?? 0), icon: Fuel },
    { label: 'Maintenance expenses', value: Number(expenses.maintenance_expenses ?? 0), icon: Wrench },
    { label: 'Operator wages', value: Number(expenses.operator_wages ?? 0), icon: HardHat },
  ];
  const totalExpenses = expenseItems.reduce((sum, e) => sum + e.value, 0);
  const seasonIncomeNum = Number(summary.income_this_season ?? 0);
  const netProfit = seasonIncomeNum - totalExpenses;
  const profitMargin =
    seasonIncomeNum > 0 ? Math.round((netProfit / seasonIncomeNum) * 100) : null;
  const outstandingNum = Number(summary.outstanding_dues ?? 0);
  const collectionTotal = totalCollected + outstandingNum;
  const collectionPct =
    collectionTotal > 0 ? Math.round((totalCollected / collectionTotal) * 100) : null;
  const openSubsidyCount = subsidyClaims.filter(
    (s) => !['approved', 'disbursed', 'paid', 'closed'].includes(String(s.claim_status || '').toLowerCase())
  ).length;
  const totalSubsidyClaimed = subsidyClaims.reduce(
    (sum, s) => sum + Number(s.claimed_amount ?? 0),
    0
  );

  return (
    <div className="page">
      {/* Dark Forest Green Seamless Tractor Hero Banner */}
      <div className="dash-hero">
        <img
          src={loginSunrise}
          alt=""
          aria-hidden="true"
          className="dash-hero-bg"
        />
        <div className="dash-hero-content">
          <div>
            <h2>Owner Dashboard</h2>
            <p>
              Real-time financial performance, equipment utilization, expenses, and subsidy status.
            </p>
          </div>

          <div className="filter-bar">
            <InputField
              name="seasonFilter"
              as="select"
              placeholder="All Seasons"
              options={['Kharif', 'Rabi', 'Zaid']}
              value={season}
              onChange={(e) => setSeason(e.target.value)}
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
            <Button variant="outline" icon={RefreshCw} onClick={loadDashboard} disabled={loading}>
              Refresh
            </Button>
          </div>
        </div>
      </div>

      <div className="dash-export-bar">
        <Button variant="outline" size="sm" icon={Download} onClick={exportCsv} disabled={loading || !data}>
          Export CSV
        </Button>
        <Button variant="outline" size="sm" icon={Share2} onClick={shareSummary} disabled={loading || !data}>
          Share
        </Button>
      </div>

      {shareMsg && <SuccessBanner message={shareMsg} onClose={() => setShareMsg('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadDashboard} />}

      {loading ? (
        <section className="card">
          <Loading message="Loading dashboard data..." />
        </section>
      ) : (
        <>
          {/* Quick Owner Actions */}
          <div className="dash-quick-actions" aria-label="Quick actions">
            <Link to="/bookings" className="dash-qa-btn">
              <ClipboardList size={16} aria-hidden="true" />
              <span>Bookings</span>
            </Link>
            <Link to="/scheduling" className="dash-qa-btn">
              <CalendarDays size={16} aria-hidden="true" />
              <span>Schedule</span>
            </Link>
            <Link to="/invoices" className="dash-qa-btn">
              <FileText size={16} aria-hidden="true" />
              <span>Invoices</span>
            </Link>
            <Link to="/payments" className="dash-qa-btn">
              <CreditCard size={16} aria-hidden="true" />
              <span>Record Payment</span>
            </Link>
            <Link to="/maintenance" className="dash-qa-btn">
              <Wrench size={16} aria-hidden="true" />
              <span>Maintenance</span>
            </Link>
          </div>

          {/* 4 Money KPI Cards */}
          <div className="stats-grid kpis-gradient">
            <DashboardCard
              title="Income Today"
              value={money(summary.income_today)}
              helper="Payments received today"
              icon={IndianRupee}
            />
            <DashboardCard
              title="Income This Week"
              value={money(summary.income_this_week)}
              helper="Weekly collections"
              icon={IndianRupee}
            />
            <DashboardCard
              title="Income This Season"
              value={money(summary.income_this_season)}
              helper={season || 'Current season'}
              icon={IndianRupee}
            />
            <DashboardCard
              title="Outstanding Dues"
              value={money(summary.outstanding_dues)}
              helper="Unpaid invoice balance"
              icon={CreditCard}
            />
          </div>

          {/* Single Fleet Status Strip */}
          <div className="card fleet-strip">
            <div className="fleet-strip-item">
              <span className="stat-icon">
                <Tractor size={20} />
              </span>
              <strong>{summary.total_equipment ?? '—'}</strong>
              <span>Total equipment</span>
            </div>
            <div className="fleet-strip-item">
              <span className="stat-icon">
                <CheckCircle2 size={20} />
              </span>
              <strong>{summary.equipment_available ?? '—'}</strong>
              <span>Available to assign</span>
            </div>
            <div className="fleet-strip-item">
              <span className="stat-icon">
                <Wrench size={20} />
              </span>
              <strong>{summary.equipment_under_maintenance ?? '—'}</strong>
              <span>Under maintenance</span>
            </div>
          </div>

          {/* Second Row: 4 Essential Business KPI Cards */}
          <div className="stats-grid kpis-gradient kpis-secondary">
            <DashboardCard
              title="Net Operating Profit"
              value={summary.income_this_season !== undefined ? money(netProfit) : '—'}
              helper={profitMargin !== null ? `${profitMargin}% season margin` : 'Season income minus expenses'}
              icon={TrendingUp}
            />
            <DashboardCard
              title="Total Expenses"
              value={money(totalExpenses)}
              helper="Fuel, maintenance & wages"
              icon={Fuel}
            />
            <DashboardCard
              title="Total Collected"
              value={money(totalCollected)}
              helper={collectionPct !== null ? `${collectionPct}% of billed total` : 'UPI + Cash collections'}
              icon={CheckCircle2}
            />
            <DashboardCard
              title="Subsidy Claims"
              value={money(totalSubsidyClaimed)}
              helper={`${openSubsidyCount} open claim(s)`}
              icon={FileText}
            />
            <DashboardCard
              title="Operators Available"
              value={
                operatorPool
                  ? `${operatorPool.available_operators} / ${operatorPool.total_operators}`
                  : '—'
              }
              helper={
                operatorPool
                  ? `${operatorPool.busy_operators} currently assigned`
                  : 'Auto-updates on dispatch'
              }
              icon={Timer}
            />
          </div>

          {/* Profit & Action Alerts + Cash vs UPI */}
          {fleetSummary.length > 0 && (
            <div className="stats-grid">
              {fleetSummary.map((item) => (
                <DashboardCard
                  key={item.equipment_type}
                  title={
                    item.equipment_type === 'tractor'
                      ? 'Tractor + Rotavator'
                      : item.equipment_type === 'seed_drill'
                      ? 'Seed Drill'
                      : item.equipment_type === 'combine_harvester'
                      ? 'Combine Harvester'
                      : 'Straw Reaper'
                  }
                  value={`${item.available} / ${item.total}`}
                  helper={`${item.busy} busy${item.maintenance ? ` · ${item.maintenance} maint.` : ''}`}
                  icon={Tractor}
                />
              ))}
            </div>
          )}

          <div className="grid-2">

            <section className="card">
              <div className="card-body">
                <h3 className="card-title">Profit &amp; Action Alerts</h3>
                <div className="dash-profit-box">
                  <span className="stat-icon">
                    <TrendingUp size={20} />
                  </span>
                  <div>
                    <small>Net Operating Profit (Season)</small>
                    <strong>{summary.income_this_season !== undefined ? money(netProfit) : '—'}</strong>
                    <span className="dash-profit-sub">
                      {profitMargin !== null ? `${profitMargin}% margin` : 'Based on recorded expenses'}
                      {collectionPct !== null ? ` · ${collectionPct}% collected` : ''}
                    </span>
                  </div>
                </div>

                <div className="dash-alerts-list">
                  <Link to="/maintenance" className="dash-alert-item">
                    <span className="dash-alert-label">
                      <Wrench size={15} aria-hidden="true" />
                      Machines under maintenance
                    </span>
                    <span className="dash-alert-right">
                      <b>{summary.equipment_under_maintenance ?? 0}</b>
                      <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </Link>
                  <Link to="/maintenance" className="dash-alert-item">
                    <span className="dash-alert-label">
                      <AlertTriangle size={15} aria-hidden="true" />
                      Upcoming services due
                    </span>
                    <span className="dash-alert-right">
                      <b>{upcomingMaint.length}</b>
                      <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </Link>
                  <Link to="/payments" className="dash-alert-item">
                    <span className="dash-alert-label">
                      <MapPin size={15} aria-hidden="true" />
                      Villages with pending dues
                    </span>
                    <span className="dash-alert-right">
                      <b>{villageDues.filter((v) => Number(v.outstanding_amount ?? 0) > 0).length}</b>
                      <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </Link>
                  <Link to="/reports" className="dash-alert-item">
                    <span className="dash-alert-label">
                      <FileText size={15} aria-hidden="true" />
                      Open subsidy claims
                    </span>
                    <span className="dash-alert-right">
                      <b>{openSubsidyCount}</b>
                      <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </Link>
                </div>
              </div>
            </section>

            <section className="card">
              <div className="card-body">
                <h3 className="card-title">Cash vs UPI collections</h3>
                {totalCollected <= 0 ? (
                  <EmptyState
                    title="No collections data"
                    description="Cash and UPI totals will display once payments are recorded."
                  />
                ) : (
                  <div className="pie-wrap">
                    <div className="donut-chart" style={{ '--v': upiPct }}>
                      <div className="donut-center">
                        <b>{shortMoney(totalCollected)}</b>
                        <small>collected</small>
                      </div>
                    </div>
                    <ul className="pie-legend">
                      <li style={{ '--k': '#1f5c39' }}>
                        <span>UPI, {Math.round(upiPct)}%</span>
                        <b>{money(upiVal)}</b>
                      </li>
                      <li style={{ '--k': '#d69a3a' }}>
                        <span>Cash, {Math.round(100 - upiPct)}%</span>
                        <b>{money(cashVal)}</b>
                      </li>
                    </ul>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Village Dues Table + Expense Breakdown */}
          <div className="grid-2">
            <section className="card">
              <div className="card-body">
                <h3 className="card-title" style={{ marginBottom: 10 }}>
                  Village-wise Outstanding Dues
                </h3>
                {villageDues.length === 0 ? (
                  <EmptyState title="No village dues data" />
                ) : (
                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Village</th>
                          <th>Share of dues</th>
                          <th className="text-right">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {villageDues.map((row, idx) => {
                          const amt = Number(row.outstanding_amount ?? 0);
                          const pct =
                            totalVillageDues > 0
                              ? Math.round((amt / totalVillageDues) * 100)
                              : 0;
                          return (
                            <tr key={row.id ?? row.village_name ?? idx}>
                              <td>
                                <span className="tbl-ico">
                                  <MapPin size={15} />
                                </span>
                                {row.village_name}
                              </td>
                              <td>
                                <div className="tbl-bar">
                                  <i style={{ width: `${pct}%` }} />
                                </div>
                                <small>{pct}%</small>
                              </td>
                              <td className="text-right">
                                <b>{money(amt)}</b>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={2}>Total</td>
                          <td className="text-right">{money(totalVillageDues)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            </section>

            <section className="card">
              <div className="card-body">
                <h3 className="card-title">Expense Breakdown</h3>
                {expenseItems.map(({ label, value, icon: Icon }) => {
                  const pct =
                    totalExpenses > 0 ? Math.round((value / totalExpenses) * 100) : 0;
                  return (
                    <div key={label} className="exp-row">
                      <span className="stat-icon">
                        <Icon size={17} />
                      </span>
                      <div className="exp-body">
                        <div className="exp-meta">
                          <span>{label}</span>
                          <b>{money(value)}</b>
                        </div>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <small style={{ color: 'var(--mute)' }}>{pct}% of expenses</small>
                      </div>
                    </div>
                  );
                })}
                <div className="exp-total">
                  <span>Total expenses</span>
                  <b>{money(totalExpenses)}</b>
                </div>
              </div>
            </section>
          </div>

          {/* Subsidy Claim Status Table */}
          <div className="grid-2">
            <section className="card">
              <div className="card-header">
                <h3 className="card-title">Machine Idle Time</h3>
              </div>
              <DataTable
                columns={[
                  { key: 'name', label: 'Machine' },
                  {
                    key: 'idle_hours_available',
                    label: 'Idle Hours',
                    render: (r) => `${Number(r.idle_hours_available ?? 0).toFixed(1)} hrs`,
                  },
                ]}
                rows={idleMachines}
                emptyTitle="No idle machine data"
              />
            </section>

            <section className="card">
              <div className="card-header">
                <h3 className="card-title">Upcoming Maintenance</h3>
              </div>
              <DataTable
                columns={[
                  { key: 'equipment_name', label: 'Machine' },
                  { key: 'meter_reading', label: 'Current Hrs' },
                  { key: 'next_service_hours', label: 'Next Service Hrs' },
                  {
                    key: 'hours_until_service',
                    label: 'Due In',
                    render: (r) => `${Number(r.hours_until_service ?? 0).toFixed(1)} hrs`,
                  },
                ]}
                rows={upcomingMaint}
                emptyTitle="No upcoming maintenance scheduled"
              />
            </section>
          </div>

          <section className="card">
            <div className="card-body">
              <h3 className="card-title" style={{ marginBottom: 10 }}>
                Subsidy Claim Status
              </h3>
              {subsidyClaims.length === 0 ? (
                <EmptyState title="No subsidy claims reported" />
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Harvester</th>
                        <th>Subsidy</th>
                        <th className="text-right">Claimed amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subsidyClaims.map((row, idx) => (
                        <tr key={row.id ?? idx}>
                          <td>
                            <span className="tbl-ico">
                              <Tractor size={15} />
                            </span>
                            {row.equipment_name || row.harvester_name || '—'}
                          </td>
                          <td>
                            {row.subsidy_percentage !== undefined
                              ? `${row.subsidy_percentage}%`
                              : '—'}
                          </td>
                          <td className="text-right">
                            <b>{money(row.claimed_amount)}</b>
                          </td>
                          <td>
                            <StatusBadge status={row.claim_status || 'Pending'} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          <VoiceBookingsSection />
        </>
      )}
    </div>
  );
}
