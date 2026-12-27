import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import './FleetOperationsOverview.css';

const SERVICE_WARNING_HOURS = 50;

const CATEGORY_LABELS = {
  tractor: 'Tractor',
  combine_harvester: 'Combine Harvester',
  seed_drill: 'Seed Drill',
  straw_reaper: 'Straw Reaper',
  rotavator: 'Rotavator',
  sprayer: 'Sprayer',
  water_pump: 'Water Pump',
};

function getCategoryLabel(type) {
  if (!type) return 'Uncategorized';
  const key = String(type).toLowerCase();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  return key.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatINR(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const hasDecimals = Math.abs(num - Math.round(num)) > 0.005;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(num);
}

function formatHours(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}

function formatPct(pct) {
  if (!Number.isFinite(pct)) return '—';
  if (pct === 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  return `${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
}

/* --------------------------------------------------------------------------
   1. Village-wise Outstanding Dues
   -------------------------------------------------------------------------- */
function VillageDuesPanel({ villageDues = [], totalOutstanding = null }) {
  const [showAll, setShowAll] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const { rows, activeCount, villageTotal, zeroCount } = useMemo(() => {
    const normalized = (Array.isArray(villageDues) ? villageDues : [])
      .map((v, idx) => ({
        id: v.id ?? v.village_id ?? idx,
        name: v.village_name || v.name || 'Unnamed Village',
        amount: Math.max(0, Number(v.outstanding_amount ?? 0)),
      }))
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

    const sum = normalized.reduce((acc, r) => acc + r.amount, 0);
    const active = normalized.filter((r) => r.amount > 0.004).length;
    return {
      rows: normalized,
      activeCount: active,
      villageTotal: sum,
      zeroCount: normalized.length - active,
    };
  }, [villageDues]);

  const visible = showAll ? rows : rows.filter((r) => r.amount > 0.004);
  const maxVal = Math.max(...rows.map((r) => r.amount), 1);
  const headlineNum =
    totalOutstanding !== null && totalOutstanding !== undefined
      ? Number(totalOutstanding)
      : null;
  const unlinkedAmount =
    headlineNum !== null && Number.isFinite(headlineNum)
      ? Math.max(0, headlineNum - villageTotal)
      : 0;

  return (
    <section className="foo-card" aria-label="Village-wise Outstanding Dues">
      <div className="foo-head">
        <div>
          <h3 className="foo-title">Village-wise Outstanding Dues</h3>
          <p className="foo-subtitle">
            {activeCount} of {rows.length} {rows.length === 1 ? 'village' : 'villages'} with pending balances
          </p>
        </div>
        <div className="foo-kpi">
          <strong className="foo-kpi-val foo-kpi-val--cost">
            {formatINR(villageTotal)}
          </strong>
          <span className="foo-kpi-meta">Linked village dues</span>
        </div>
      </div>

      <div className="foo-body">
        {visible.length === 0 ? (
          <div className="foo-empty">
            <p className="foo-empty-title">No village-linked outstanding dues</p>
            <p className="foo-empty-sub">
              {zeroCount > 0
                ? `${zeroCount} ${zeroCount === 1 ? 'village has' : 'villages have'} ₹0 outstanding.`
                : 'No village records returned.'}
            </p>
          </div>
        ) : (
          <div className="foo-list">
            {visible.map((v) => {
              const pct = villageTotal > 0 ? (v.amount / villageTotal) * 100 : 0;
              const barPct = v.amount > 0 ? Math.max(2, (v.amount / maxVal) * 100) : 0;
              const isExpanded = expandedId === v.id;
              return (
                <div key={v.id} className="foo-item">
                  <button
                    type="button"
                    className="foo-item-btn"
                    onClick={() => setExpandedId((prev) => (prev === v.id ? null : v.id))}
                    aria-expanded={isExpanded}
                  >
                    <div className="foo-row-top">
                      <span className="foo-row-left">
                        <span className="foo-chevron" aria-hidden="true">
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </span>
                        <span className="foo-row-name">{v.name}</span>
                      </span>
                      <span className="foo-row-right">
                        <span className="foo-row-meta">{formatPct(pct)}</span>
                        <strong className={`foo-row-val${v.amount === 0 ? ' foo-row-val--zero' : ''}`}>
                          {formatINR(v.amount)}
                        </strong>
                      </span>
                    </div>
                    <div className="foo-bar-track">
                      <div
                        className="foo-bar-fill foo-bar-fill--cost"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="foo-detail">
                      <span className="foo-detail-text">
                        Share of village dues: <strong>{formatPct(pct)}</strong>
                      </span>
                      <Link to="/invoices" className="foo-inline-link">
                        View Invoices
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {unlinkedAmount > 0.004 && (
          <p className="foo-note foo-note--warn">
            {formatINR(unlinkedAmount)} in unpaid invoices is not linked to a village.{' '}
            <Link to="/invoices" className="foo-inline-link">
              Review Invoices
            </Link>
          </p>
        )}

        {zeroCount > 0 && (
          <div className="foo-foot">
            <button
              type="button"
              className="foo-link-btn"
              onClick={() => setShowAll((prev) => !prev)}
            >
              {showAll
                ? 'Hide zero-balance villages'
                : `View all (${rows.length} villages)`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------------
   2. Expense Breakdown
   -------------------------------------------------------------------------- */
function ExpenseBreakdownPanel({
  fuelRows,
  maintRows,
  wageRows,
  periodLabel = '',
}) {
  const { items, total, hasAnyRecorded } = useMemo(() => {
    const sumField = (arr, key) => {
      if (!Array.isArray(arr) || arr.length === 0) return { recorded: false, value: 0 };
      let any = false;
      let sum = 0;
      for (const r of arr) {
        if (r?.[key] !== undefined && r?.[key] !== null && r?.[key] !== '') {
          const n = Number(r[key]);
          if (Number.isFinite(n)) {
            sum += n;
            if (n > 0) any = true;
          }
        }
      }
      return { recorded: any, value: sum };
    };

    const fuel = sumField(fuelRows, 'fuel_expense');
    const maint = sumField(maintRows, 'maintenance_expense');
    const wages = sumField(wageRows, 'amount');

    const totalSum = fuel.value + maint.value + wages.value;
    const list = [
      { key: 'fuel', label: 'Fuel Expenses', tone: 'fuel', ...fuel },
      { key: 'maint', label: 'Maintenance Expenses', tone: 'maint', ...maint },
      { key: 'wages', label: 'Operator Wages', tone: 'wages', ...wages },
    ].map((item) => ({
      ...item,
      pct: totalSum > 0 ? (item.value / totalSum) * 100 : 0,
    }));

    return {
      items: list,
      total: totalSum,
      hasAnyRecorded: fuel.recorded || maint.recorded || wages.recorded,
    };
  }, [fuelRows, maintRows, wageRows]);

  return (
    <section className="foo-card" aria-label="Expense Breakdown">
      <div className="foo-head">
        <div>
          <h3 className="foo-title">Expense Breakdown</h3>
          <p className="foo-subtitle">
            Operating expense composition{periodLabel ? ` · ${periodLabel}` : ''}
          </p>
        </div>
        <div className="foo-kpi">
          <strong className="foo-kpi-val foo-kpi-val--cost">
            {hasAnyRecorded ? formatINR(total) : '—'}
          </strong>
          <span className="foo-kpi-meta">Total recorded</span>
        </div>
      </div>

      <div className="foo-body foo-body--padded">
        {!hasAnyRecorded ? (
          <div className="foo-empty">
            <p className="foo-empty-title">No operating expenses recorded</p>
            <p className="foo-empty-sub">
              Fuel, maintenance, and operator wage records for this date range will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="foo-split-bar" role="img" aria-label="Expense composition">
              {items.map((item) =>
                item.value > 0 ? (
                  <div
                    key={item.key}
                    className={`foo-split-seg foo-split-seg--${item.tone}`}
                    style={{ width: `${item.pct}%` }}
                  />
                ) : null
              )}
            </div>

            <div className="foo-list">
              {items.map((item) => (
                <div key={item.key} className="foo-exp-row">
                  <span className="foo-row-left">
                    <span className={`foo-dot foo-dot--${item.tone}`} aria-hidden="true" />
                    <span className="foo-row-name">{item.label}</span>
                  </span>
                  <span className="foo-row-right">
                    {item.recorded ? (
                      <>
                        <span className="foo-row-meta">{formatPct(item.pct)}</span>
                        <strong className="foo-row-val">{formatINR(item.value)}</strong>
                      </>
                    ) : (
                      <span className="foo-unrecorded">No records</span>
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className="foo-foot">
              <Link to="/fuel-records" className="foo-inline-link">
                Fuel Records
              </Link>
              <Link to="/maintenance" className="foo-inline-link">
                Maintenance
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------------
   3. Machine Productivity / Idle Time
   -------------------------------------------------------------------------- */
function MachineIdlePanel({ idleRows = [], periodLabel = '' }) {
  const [showAll, setShowAll] = useState(false);
  const [expandedKey, setExpandedKey] = useState(null);

  const { categories, totalIdle, withIdleCount, zeroRecordedCount, unrecordedCount } = useMemo(() => {
    const map = new Map();
    let totIdle = 0;
    let withIdle = 0;
    let zeroRec = 0;
    let unrec = 0;

    for (const row of Array.isArray(idleRows) ? idleRows : []) {
      const typeKey = row?.equipment_type
        ? String(row.equipment_type).toLowerCase()
        : 'uncategorized';
      const hasRaw =
        row?.idle_hours_available !== undefined && row?.idle_hours_available !== null;
      const idleHrs = hasRaw ? Math.max(0, Number(row.idle_hours_available)) : 0;
      const completedAssigns =
        row?.completed_assignments !== undefined && row?.completed_assignments !== null
          ? Number(row.completed_assignments)
          : null;
      // Distinguish confirmed 0 idle hrs (had completed work) vs unrecorded (no completed work)
      const isRecorded =
        completedAssigns !== null ? completedAssigns > 0 || idleHrs > 0 : hasRaw && idleHrs > 0;

      if (idleHrs > 0) withIdle += 1;
      else if (isRecorded) zeroRec += 1;
      else unrec += 1;

      totIdle += idleHrs;

      if (!map.has(typeKey)) {
        map.set(typeKey, {
          equipment_type: typeKey,
          label: getCategoryLabel(typeKey),
          total_idle: 0,
          hasRecorded: false,
          machines: [],
        });
      }
      const bucket = map.get(typeKey);
      bucket.total_idle += idleHrs;
      if (isRecorded) bucket.hasRecorded = true;
      bucket.machines.push({
        id: row?.id,
        name: row?.name || row?.equipment_name || 'Unnamed Machine',
        code: row?.code || (row?.id != null ? `#${row.id}` : '—'),
        idle_hours: idleHrs,
        isRecorded,
      });
    }

    const list = Array.from(map.values())
      .map((cat) => ({
        ...cat,
        machines: [...cat.machines].sort((a, b) => b.idle_hours - a.idle_hours || a.id - b.id),
      }))
      .sort((a, b) => b.total_idle - a.total_idle || a.label.localeCompare(b.label));

    return {
      categories: list,
      totalIdle: totIdle,
      withIdleCount: withIdle,
      zeroRecordedCount: zeroRec,
      unrecordedCount: unrec,
    };
  }, [idleRows]);

  const nonZero = categories.filter((c) => c.total_idle > 0.004);
  const visible = showAll ? categories : nonZero;
  const hiddenCount = categories.length - nonZero.length;
  const maxIdle = Math.max(...categories.map((c) => c.total_idle), 1);

  return (
    <section className="foo-card" aria-label="Machine Productivity and Idle Time">
      <div className="foo-head">
        <div>
          <h3 className="foo-title">Machine Productivity &amp; Idle Time</h3>
          <p className="foo-subtitle">
            {withIdleCount} with idle time · {zeroRecordedCount} at 0 hrs · {unrecordedCount} unrecorded
          </p>
        </div>
        <div className="foo-kpi">
          <strong className="foo-kpi-val">{formatHours(totalIdle)} hrs</strong>
          <span className="foo-kpi-meta">Total idle recorded</span>
        </div>
      </div>

      <div className="foo-body">
        {visible.length === 0 ? (
          <div className="foo-empty">
            <p className="foo-empty-title">No recorded idle time</p>
            <p className="foo-empty-sub">
              {hiddenCount > 0
                ? `${unrecordedCount} machines have no completed assignments in this period. Click "View all" below to inspect.`
                : 'Idle hours appear once completed assignments exceed logged operating hours.'}
            </p>
          </div>
        ) : (
          <div className="foo-list">
            {visible.map((cat) => {
              const isExpanded = expandedKey === cat.equipment_type;
              const barPct = cat.total_idle > 0 ? Math.max(2, (cat.total_idle / maxIdle) * 100) : 0;
              return (
                <div key={cat.equipment_type} className="foo-item">
                  <button
                    type="button"
                    className="foo-item-btn"
                    onClick={() =>
                      setExpandedKey((prev) =>
                        prev === cat.equipment_type ? null : cat.equipment_type
                      )
                    }
                    aria-expanded={isExpanded}
                  >
                    <div className="foo-row-top">
                      <span className="foo-row-left">
                        <span className="foo-chevron" aria-hidden="true">
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </span>
                        <span className="foo-row-name">{cat.label}</span>
                        <span className="foo-row-meta">
                          {cat.machines.length} {cat.machines.length === 1 ? 'machine' : 'machines'}
                        </span>
                      </span>
                      <strong
                        className={`foo-row-val${cat.total_idle === 0 ? ' foo-row-val--zero' : ''}`}
                      >
                        {cat.total_idle > 0
                          ? `${formatHours(cat.total_idle)} hrs`
                          : cat.hasRecorded
                          ? '0 hrs'
                          : 'No completed jobs'}
                      </strong>
                    </div>
                    <div className="foo-bar-track">
                      <div
                        className="foo-bar-fill foo-bar-fill--amber"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="foo-machines">
                      {cat.machines.map((m) => (
                        <div key={m.id ?? `${cat.equipment_type}-${m.code}`} className="foo-machine-row">
                          <span className="foo-machine-id">
                            <span className="foo-machine-name">{m.name}</span>
                            <span className="foo-machine-code">{m.code}</span>
                          </span>
                          <span className="foo-machine-right">
                            <strong className={m.idle_hours === 0 ? 'foo-row-val--zero' : ''}>
                              {m.idle_hours > 0
                                ? `${formatHours(m.idle_hours)} hrs`
                                : m.isRecorded
                                ? '0 hrs'
                                : 'Unrecorded'}
                            </strong>
                            {periodLabel && (
                              <span className="foo-machine-sub">{periodLabel}</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {hiddenCount > 0 && (
          <div className="foo-foot">
            <button
              type="button"
              className="foo-link-btn"
              onClick={() => setShowAll((prev) => !prev)}
            >
              {showAll ? 'Hide zero-hour categories' : `View all (${categories.length} categories)`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------------
   4. Maintenance Priority Watchlist
   -------------------------------------------------------------------------- */
function MaintenanceWatchlistPanel({ items = [] }) {
  const { rows, counts } = useMemo(() => {
    const summary = { overdue: 0, due_soon: 0, scheduled: 0, healthy: 0 };
    const normalized = (Array.isArray(items) ? items : []).map((m) => {
      const meter = Number(m.meter_reading ?? 0);
      const threshold = Number(m.next_service_hours ?? 0);
      const remaining =
        m.hours_until_service !== undefined && m.hours_until_service !== null
          ? Number(m.hours_until_service)
          : threshold - meter;
      const statusRaw = String(m.maintenance_status || '').toLowerCase();

      let priority = 'healthy';
      let label = 'Healthy';
      if (remaining < 0) {
        priority = 'overdue';
        label = 'Overdue';
      } else if (remaining <= SERVICE_WARNING_HOURS) {
        priority = 'due_soon';
        label = 'Due Soon';
      } else if (statusRaw === 'pending' || statusRaw === 'in_progress') {
        priority = 'scheduled';
        label = 'Scheduled';
      }

      summary[priority] += 1;
      return {
        id: m.id,
        equipment_id: m.equipment_id,
        name: m.equipment_name || 'Equipment',
        code: m.equipment_code || (m.equipment_id != null ? `#${m.equipment_id}` : '—'),
        meter,
        threshold,
        remaining,
        priority,
        label,
      };
    });

    normalized.sort((a, b) => a.remaining - b.remaining);
    return { rows: normalized, counts: summary };
  }, [items]);

  return (
    <section className="foo-card" aria-label="Maintenance Priority Watchlist">
      <div className="foo-head">
        <div>
          <h3 className="foo-title">Maintenance Priority Watchlist</h3>
          <p className="foo-subtitle">
            Threshold − meter reading · Due soon within {SERVICE_WARNING_HOURS} hrs
          </p>
        </div>
        <div className="foo-chips">
          {counts.overdue > 0 && (
            <span className="foo-chip foo-chip--overdue">{counts.overdue} overdue</span>
          )}
          {counts.due_soon > 0 && (
            <span className="foo-chip foo-chip--due_soon">{counts.due_soon} due soon</span>
          )}
          {counts.healthy > 0 && (
            <span className="foo-chip foo-chip--healthy">{counts.healthy} healthy</span>
          )}
        </div>
      </div>

      <div className="foo-body">
        {rows.length === 0 ? (
          <div className="foo-empty">
            <p className="foo-empty-title">No service thresholds tracked</p>
            <p className="foo-empty-sub">
              Completed maintenance records with a next service threshold appear here.
            </p>
          </div>
        ) : (
          <div className="foo-list">
            {rows.map((m) => (
              <div key={m.id} className="foo-maint-row">
                <div className="foo-maint-left">
                  <div className="foo-machine-id">
                    <span className={`foo-dot foo-dot--${m.priority}`} aria-hidden="true" />
                    <span className="foo-row-name">{m.name}</span>
                    <span className="foo-machine-code">{m.code}</span>
                  </div>
                  <span className="foo-machine-sub">
                    Meter {formatHours(m.meter)} hrs · Threshold {formatHours(m.threshold)} hrs
                  </span>
                </div>
                <div className="foo-maint-right">
                  <strong className={`foo-maint-hrs foo-maint-hrs--${m.priority}`}>
                    {m.remaining < 0
                      ? `${formatHours(Math.abs(m.remaining))} hrs overdue`
                      : `${formatHours(m.remaining)} hrs left`}
                  </strong>
                  <span className="foo-maint-status">{m.label}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="foo-foot">
          <Link to="/maintenance" className="foo-inline-link">
            Open Maintenance Workshop
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function FleetOperationsOverview({
  villageDues = [],
  totalOutstanding = null,
  fuelRows = [],
  maintRows = [],
  wageRows = [],
  idleRows = [],
  upcomingMaintenance = [],
  periodLabel = '',
}) {
  return (
    <div className="foo-grid">
      <VillageDuesPanel
        villageDues={villageDues}
        totalOutstanding={totalOutstanding}
      />
      <ExpenseBreakdownPanel
        fuelRows={fuelRows}
        maintRows={maintRows}
        wageRows={wageRows}
        periodLabel={periodLabel}
      />
      <MachineIdlePanel
        idleRows={idleRows}
        periodLabel={periodLabel}
      />
      <MaintenanceWatchlistPanel items={upcomingMaintenance} />
    </div>
  );
}
