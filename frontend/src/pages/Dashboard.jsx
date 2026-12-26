import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  CreditCard,
  FileText,
  IndianRupee,
  RefreshCw,
  Timer,
  Tractor,
  Wrench,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DashboardCard from '../components/DashboardCard';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Loading from '../components/Loading';
import StatusBadge from '../components/StatusBadge';
import { EmptyState, ErrorBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { dashboardApi } from '../services/api';

function money(val) {
  if (val === undefined || val === null || val === '') return '—';
  const num = Number(val);
  return Number.isNaN(num) ? '—' : `₹${num.toFixed(2)}`;
}

function BarChartList({ items = [], valueKey = 'value', labelKey = 'label', format = money, color = '' }) {
  if (!items.length) {
    return (
      <EmptyState
        title="No data available"
        description="Values will render once the backend returns report records."
      />
    );
  }
  const max = Math.max(...items.map((item) => Number(item[valueKey] ?? 0)), 1);

  return (
    <div className="bar-chart">
      {items.map((item, idx) => {
        const raw = Number(item[valueKey] ?? 0);
        const pct = Math.max(0, Math.min(100, (raw / max) * 100));
        return (
          <div key={item.id ?? item[labelKey] ?? idx} className="bar-row">
            <div className="bar-meta">
              <span className="bar-label">{item[labelKey] || '—'}</span>
              <span className="bar-value">{format(raw)}</span>
            </div>
            <div className="bar-track">
              <div
                className={`bar-fill ${color}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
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

  // Never render financial dashboard info for Operator or Farmer roles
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
        { label: 'Cash', value: Number(data.collections.cash ?? 0) },
        { label: 'UPI', value: Number(data.collections.upi ?? 0) },
      ]
    : [];
  const expenses = data?.expenses || {};
  const subsidyClaims = Array.isArray(data?.subsidy_claims) ? data.subsidy_claims : [];

  return (
    <div className="page">
      <PageHeader
        title="Owner Dashboard"
        description="Real-time financial performance, equipment utilization, expenses, and subsidy status."
        actions={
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
        }
      />

      {error && !loading && <ErrorBanner message={error} onRetry={loadDashboard} />}

      {loading ? (
        <section className="card">
          <Loading message="Loading dashboard data..." />
        </section>
      ) : (
        <>
          <div className="stats-grid">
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
            <DashboardCard
              title="Total Equipment"
              value={summary.total_equipment ?? '—'}
              helper="Registered fleet"
              icon={Tractor}
            />
            <DashboardCard
              title="Equipment Available"
              value={summary.equipment_available ?? '—'}
              helper="Ready to assign"
              icon={Tractor}
            />
            <DashboardCard
              title="Under Maintenance"
              value={summary.equipment_under_maintenance ?? '—'}
              helper="Unavailable for dispatch"
              icon={Wrench}
            />
          </div>

          <div className="grid-2">
            <section className="card">
              <div className="card-header">
                <h3 className="card-title">Income by Machine</h3>
              </div>
              <div className="card-body">
                <BarChartList
                  items={incomeByMachine}
                  labelKey="equipment_name"
                  valueKey="income"
                />
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h3 className="card-title">Running Cost by Machine</h3>
              </div>
              <div className="card-body">
                <BarChartList
                  items={runningCostByMachine}
                  labelKey="equipment_name"
                  valueKey="cost"
                  color="danger"
                />
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h3 className="card-title">Equipment Utilization</h3>
              </div>
              <div className="card-body">
                <BarChartList
                  items={utilization}
                  labelKey="equipment_name"
                  valueKey="utilization_percent"
                  format={(v) => `${v}%`}
                  color="info"
                />
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h3 className="card-title">Cash vs UPI Collections</h3>
              </div>
              <div className="card-body">
                <BarChartList
                  items={collections}
                  labelKey="label"
                  valueKey="value"
                  color="info"
                />
              </div>
            </section>
          </div>

          <div className="grid-2">
            <section className="card">
              <div className="card-header">
                <h3 className="card-title">Village-wise Outstanding Dues</h3>
              </div>
              <DataTable
                columns={[
                  { key: 'village_name', label: 'Village' },
                  {
                    key: 'outstanding_amount',
                    label: 'Outstanding Dues',
                    render: (row) => money(row.outstanding_amount),
                  },
                ]}
                rows={villageDues}
                emptyTitle="No village dues data"
              />
            </section>

            <section className="card">
              <div className="card-header">
                <h3 className="card-title">Expense Breakdown</h3>
              </div>
              <div className="card-body">
                <div className="legend-list">
                  <div className="legend-item">
                    <span>Fuel Expenses</span>
                    <strong>{money(expenses.fuel_expenses)}</strong>
                  </div>
                  <div className="legend-item">
                    <span>Maintenance Expenses</span>
                    <strong>{money(expenses.maintenance_expenses)}</strong>
                  </div>
                  <div className="legend-item">
                    <span>Operator Wages</span>
                    <strong>{money(expenses.operator_wages)}</strong>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <section className="card">
            <div className="card-header">
              <h3 className="card-title">Subsidy Claim Status</h3>
            </div>
            <DataTable
              columns={[
                {
                  key: 'equipment_name',
                  label: 'Harvester',
                  render: (row) => row.equipment_name || row.harvester_name || '—',
                },
                {
                  key: 'subsidy_percentage',
                  label: 'Subsidy %',
                  render: (row) =>
                    row.subsidy_percentage !== undefined ? `${row.subsidy_percentage}%` : '—',
                },
                {
                  key: 'claimed_amount',
                  label: 'Claimed Amount',
                  render: (row) => money(row.claimed_amount),
                },
                {
                  key: 'claim_status',
                  label: 'Status',
                  render: (row) => <StatusBadge status={row.claim_status || 'Pending'} />,
                },
              ]}
              rows={subsidyClaims}
              emptyTitle="No subsidy claims reported"
            />
          </section>
        </>
      )}
    </div>
  );
}
