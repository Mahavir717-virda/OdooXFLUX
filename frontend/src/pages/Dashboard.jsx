import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  CreditCard,
  FileText,
  Fuel,
  HardHat,
  IndianRupee,
  MapPin,
  RefreshCw,
  Timer,
  Tractor,
  Wrench,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DashboardCard from '../components/DashboardCard';
import InputField from '../components/InputField';
import Loading from '../components/Loading';
import StatusBadge from '../components/StatusBadge';
import { EmptyState, ErrorBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { dashboardApi } from '../services/api';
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

function splitMachineName(raw = '') {
  const match = String(raw).match(/^(.*)\s*\((.*)\)$/);
  if (match) return { main: match[1], code: match[2] };
  return { main: raw || '—', code: '' };
}

function NonFinancialHome({ role, name }) {
  const isOperator = role === ROLES.OPERATOR;
  return (
    <div className="page">
      <PageHeader
        title={`Welcome, ${name || 'User'}`}
        description={
          isOperator
            ? 'Access your assigned jobs, schedule, and work tracking.'
            : 'View your bookings, work confirmations, invoices, and payments.'
        }
      />
      <div className="grid-2">
        <DashboardCard
          title={isOperator ? 'Assigned Jobs' : 'My Bookings'}
          value={<Link to="/bookings" className="btn btn-secondary btn-sm">Open</Link>}
          helper="View active and upcoming bookings"
          icon={CalendarDays}
        />
        <DashboardCard
          title={isOperator ? 'Work Tracking' : 'Work Confirmations'}
          value={<Link to="/work-tracking" className="btn btn-secondary btn-sm">Open</Link>}
          helper={
            isOperator
              ? 'Log meter readings, hours, and completed area'
              : 'Review and confirm completed jobs'
          }
          icon={Timer}
        />
        {!isOperator && (
          <>
            <DashboardCard
              title="Invoices"
              value={<Link to="/invoices" className="btn btn-secondary btn-sm">Open</Link>}
              helper="View your billing statements"
              icon={FileText}
            />
            <DashboardCard
              title="Payments"
              value={<Link to="/payments" className="btn btn-secondary btn-sm">Open</Link>}
              helper="View payment history and dues"
              icon={CreditCard}
            />
          </>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { role, user } = useAuth();
  const isAuthorized = role === ROLES.ADMIN || role === ROLES.MANAGER;

  const [season, setSeason] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(isAuthorized);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!isAuthorized) return;
    setLoading(true);
    setError('');
    try {
      const params = {
        ...(season ? { season } : {}),
        ...(fromDate ? { from_date: fromDate } : {}),
        ...(toDate ? { to_date: toDate } : {}),
      };
      const result = await dashboardApi.getOwnerDashboard(params);
      setData(result || null);
    } catch (err) {
      setError(err?.message || 'Failed to load dashboard metrics.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, season, fromDate, toDate]);

  useEffect(() => {
    if (!isAuthorized) return;
    let active = true;
    const params = {
      ...(season ? { season } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
    };
    dashboardApi
      .getOwnerDashboard(params)
      .then((result) => {
        if (active) setData(result || null);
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
  }, [isAuthorized, season, fromDate, toDate]);

  if (!isAuthorized) {
    return <NonFinancialHome role={role} name={user?.name} />;
  }

  const summary = data?.summary || {};
  const incomeByMachine = Array.isArray(data?.income_by_machine) ? data.income_by_machine : [];
  const runningCostByMachine = Array.isArray(data?.running_cost_by_machine)
    ? data.running_cost_by_machine
    : [];
  const utilization = Array.isArray(data?.equipment_utilization)
    ? data.equipment_utilization
    : [];
  const villageDues = Array.isArray(data?.village_outstanding_dues)
    ? data.village_outstanding_dues
    : [];
  const collections = Array.isArray(data?.cash_vs_upi)
    ? data.cash_vs_upi
    : data?.collections
    ? [
        { label: 'UPI', value: Number(data.collections.upi ?? 0) },
        { label: 'Cash', value: Number(data.collections.cash ?? 0) },
      ]
    : [];
  const expenses = data?.expenses || {};
  const subsidyClaims = Array.isArray(data?.subsidy_claims) ? data.subsidy_claims : [];

  // Combine income & running cost by machine for the grouped column chart
  const machineComparisons = incomeByMachine.map((item, idx) => {
    const costMatch =
      runningCostByMachine.find(
        (c) =>
          (c.id !== undefined && c.id === item.id) ||
          c.equipment_name === item.equipment_name
      ) || runningCostByMachine[idx];
    const income = Number(item.income ?? 0);
    const cost = Number(costMatch?.cost ?? 0);
    return {
      id: item.id ?? idx,
      name: item.equipment_name || '—',
      income,
      cost,
    };
  });

  const maxColVal = Math.max(
    ...machineComparisons.flatMap((m) => [m.income, m.cost]),
    1
  );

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

      {error && !loading && <ErrorBanner message={error} onRetry={loadDashboard} />}

      {loading ? (
        <section className="card">
          <Loading message="Loading dashboard data..." />
        </section>
      ) : (
        <>
          {/* 4 Gradient Money KPI Cards */}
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

          {/* Grouped Column Chart + Utilization Rings + Donut Pie */}
          <div className="grid-2">
            <section className="card dash-wide">
              <div className="card-body">
                <div className="chart-title-row">
                  <h3 className="card-title">Income and running cost by machine</h3>
                  <div className="chart-key">
                    <span style={{ '--k': '#1f5c39' }}>Income</span>
                    <span style={{ '--k': '#d69a3a' }}>Running cost</span>
                  </div>
                </div>
                {machineComparisons.length === 0 ? (
                  <EmptyState
                    title="No machine financial data"
                    description="Income and running cost comparisons will appear once returned by the backend."
                  />
                ) : (
                  <div className="cols-grid">
                    {machineComparisons.map((m) => {
                      const label = splitMachineName(m.name);
                      return (
                        <div key={m.id}>
                          <div className="col-plot">
                            <div
                              className="col-bar in"
                              style={{ height: `${(m.income / maxColVal) * 100}%` }}
                              title={money(m.income)}
                            >
                              <span>{shortMoney(m.income)}</span>
                            </div>
                            <div
                              className="col-bar out"
                              style={{ height: `${(m.cost / maxColVal) * 100}%` }}
                              title={money(m.cost)}
                            >
                              <span>{shortMoney(m.cost)}</span>
                            </div>
                          </div>
                          <div className="col-name">
                            <b>{label.main}</b>
                            {label.code && <small>{label.code}</small>}
                          </div>
                          <div className="col-left-pill">
                            {money(m.income - m.cost)} after running cost
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            <section className="card">
              <div className="card-body">
                <h3 className="card-title">Equipment utilization</h3>
                {utilization.length === 0 ? (
                  <EmptyState
                    title="No utilization data"
                    description="Equipment utilization percentages will load from the backend."
                  />
                ) : (
                  <div className="rings-grid">
                    {utilization.map((u, idx) => {
                      const pct = Math.max(0, Math.min(100, Number(u.utilization_percent ?? 0)));
                      const label = splitMachineName(u.equipment_name);
                      return (
                        <div key={u.id ?? idx}>
                          <div className="ring-circle" style={{ '--v': pct }}>
                            <b>{pct}%</b>
                          </div>
                          <b style={{ display: 'block', fontSize: 14 }}>{label.main}</b>
                          {label.code && (
                            <small style={{ color: 'var(--mute)' }}>{label.code}</small>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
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
        </>
      )}
    </div>
  );
}
