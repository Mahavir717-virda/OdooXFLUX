import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  CreditCard,
  Download,
  FileText,
  IndianRupee,
  RefreshCw,
  Share2,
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
import { EmptyState, ErrorBanner, SuccessBanner } from '../components/StateMessage';
import VoiceBookingsSection from '../components/VoiceBookingsSection';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { dashboardApi, schedulingApi } from '../services/api';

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
  const runningCostByMachine = (
    Array.isArray(data?.running_cost_by_machine) ? data.running_cost_by_machine : []
  ).map((item) => ({
    ...item,
    equipment_name: item.equipment_name || item.name,
    cost: Number(item.running_cost ?? item.cost ?? 0),
  }));
  const rawUtil = Array.isArray(data?.machine_utilization)
    ? data.machine_utilization
    : Array.isArray(data?.equipment_utilization)
    ? data.equipment_utilization
    : [];
  const utilization = rawUtil.map((item) => {
    const completed = Number(item.completed_hours ?? 0);
    const scheduled = Number(item.scheduled_hours ?? 0);
    const pct =
      item.utilization_percent !== undefined
        ? Number(item.utilization_percent)
        : scheduled > 0
        ? Math.round((completed / scheduled) * 100)
        : 0;
    return {
      ...item,
      equipment_name: item.equipment_name || item.name,
      utilization_percent: pct,
    };
  });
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
        { label: 'Cash', value: Number(data.collections.cash ?? 0) },
        { label: 'UPI', value: Number(data.collections.upi ?? 0) },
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
            <Button variant="outline" icon={Download} onClick={exportCsv} disabled={loading || !data}>
              Export CSV
            </Button>
            <Button variant="outline" icon={Share2} onClick={shareSummary} disabled={loading || !data}>
              Share
            </Button>
          </div>
        }
      />

      {shareMsg && <SuccessBanner message={shareMsg} onClose={() => setShareMsg('')} />}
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

          <VoiceBookingsSection />
        </>
      )}
    </div>
  );
}
