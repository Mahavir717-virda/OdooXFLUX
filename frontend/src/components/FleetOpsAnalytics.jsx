import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import './FleetOpsAnalytics.css';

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

function formatPct(pct) {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—';
  if (pct === 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  return `${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
}

function formatHours(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}

function EquipmentUtilizationPanel({ rows = [], periodLabel = '' }) {
  const [expandedKey, setExpandedKey] = useState(null);

  const { categories, overallPct, totalCompleted, totalAvailable, totalMachines } = useMemo(() => {
    const map = new Map();
    let totComp = 0;
    let totAvail = 0;
    let totMachines = 0;

    for (const row of Array.isArray(rows) ? rows : []) {
      const typeKey = row?.equipment_type
        ? String(row.equipment_type).toLowerCase()
        : 'uncategorized';
      const completed = Math.max(0, Number(row?.completed_hours ?? 0));
      const scheduled = Math.max(0, Number(row?.scheduled_hours ?? 0));
      const available =
        row?.available_hours !== undefined && row?.available_hours !== null
          ? Math.max(0, Number(row.available_hours))
          : null;

      if (!map.has(typeKey)) {
        map.set(typeKey, {
          equipment_type: typeKey,
          label: getCategoryLabel(typeKey),
          completed_hours: 0,
          scheduled_hours: 0,
          available_hours: 0,
          hasAvailable: false,
          active_machines: 0,
          machines: [],
        });
      }

      const bucket = map.get(typeKey);
      bucket.completed_hours += completed;
      bucket.scheduled_hours += scheduled;
      if (available !== null) {
        bucket.available_hours += available;
        bucket.hasAvailable = true;
      }
      if (completed > 0) bucket.active_machines += 1;

      const machinePct =
        available !== null && available > 0 ? (completed / available) * 100 : null;

      bucket.machines.push({
        id: row?.id,
        name: row?.equipment_name || row?.name || 'Unnamed Machine',
        code: row?.code || (row?.id != null ? `#${row.id}` : '—'),
        completed_hours: completed,
        scheduled_hours: scheduled,
        available_hours: available,
        utilization_pct: machinePct,
      });

      totComp += completed;
      if (available !== null) totAvail += available;
      totMachines += 1;
    }

    const list = Array.from(map.values())
      .map((cat) => {
        const pct =
          cat.hasAvailable && cat.available_hours > 0
            ? (cat.completed_hours / cat.available_hours) * 100
            : null;
        return {
          ...cat,
          utilization_pct: pct,
          machines: [...cat.machines].sort(
            (a, b) => b.completed_hours - a.completed_hours || a.id - b.id
          ),
        };
      })
      .sort(
        (a, b) =>
          (b.utilization_pct ?? -1) - (a.utilization_pct ?? -1) ||
          b.completed_hours - a.completed_hours ||
          a.label.localeCompare(b.label)
      );

    return {
      categories: list,
      overallPct: totAvail > 0 ? (totComp / totAvail) * 100 : null,
      totalCompleted: totComp,
      totalAvailable: totAvail,
      totalMachines: totMachines,
    };
  }, [rows]);

  const maxBarPct = Math.max(
    ...categories.map((c) => Math.max(0, Math.min(100, c.utilization_pct ?? 0))),
    1
  );

  return (
    <section className="foa-card" aria-label="Equipment Utilization">
      <div className="foa-head">
        <div>
          <h3 className="foa-title">Equipment Utilization</h3>
          <p className="foa-subtitle">
            Actual operating hrs ÷ available hrs (10 hrs/day minus downtime)
            {periodLabel ? ` · ${periodLabel}` : ''}
          </p>
        </div>
        {overallPct !== null && (
          <div className="foa-kpi">
            <strong className="foa-kpi-val">{formatPct(overallPct)}</strong>
            <span className="foa-kpi-meta">
              {formatHours(totalCompleted)} / {formatHours(totalAvailable)} hrs · {totalMachines} machines
            </span>
          </div>
        )}
      </div>

      <div className="foa-body">
        {categories.length === 0 ? (
          <div className="foa-empty">
            <p className="foa-empty-title">No equipment utilization data</p>
            <p className="foa-empty-sub">
              Utilization appears once equipment records exist for this period.
            </p>
          </div>
        ) : (
          <div className="foa-list">
            {categories.map((cat) => {
              const isExpanded = expandedKey === cat.equipment_type;
              const isOver100 = (cat.utilization_pct ?? 0) > 100;
              // Scale bar cleanly while preserving visual distinction for small positive values
              const widthPct =
                cat.utilization_pct && cat.utilization_pct > 0
                  ? Math.max(2, Math.min(100, (cat.utilization_pct / maxBarPct) * 100))
                  : 0;
              return (
                <div key={cat.equipment_type} className="foa-cat">
                  <button
                    type="button"
                    className="foa-cat-btn"
                    onClick={() =>
                      setExpandedKey((prev) =>
                        prev === cat.equipment_type ? null : cat.equipment_type
                      )
                    }
                    aria-expanded={isExpanded}
                  >
                    <div className="foa-cat-top">
                      <span className="foa-cat-left">
                        <span className="foa-chevron" aria-hidden="true">
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </span>
                        <span className="foa-cat-name">{cat.label}</span>
                        <span className="foa-cat-meta">
                          {cat.machines.length} {cat.machines.length === 1 ? 'machine' : 'machines'}
                          {cat.active_machines > 0 ? ` · ${cat.active_machines} operating` : ''}
                        </span>
                      </span>
                      <span className="foa-cat-right">
                        <span className="foa-cat-hrs">
                          {formatHours(cat.completed_hours)}
                          {cat.hasAvailable ? ` / ${formatHours(cat.available_hours)} hrs` : ' hrs'}
                        </span>
                        <strong
                          className={`foa-cat-pct${isOver100 ? ' foa-cat-pct--warn' : ''}`}
                        >
                          {formatPct(cat.utilization_pct)}
                        </strong>
                      </span>
                    </div>
                    <div className="foa-bar-track">
                      <div
                        className={`foa-bar-fill${isOver100 ? ' foa-bar-fill--warn' : ''}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="foa-machines">
                      {cat.machines.map((m) => (
                        <div key={m.id ?? `${cat.equipment_type}-${m.code}`} className="foa-machine-row">
                          <div className="foa-machine-id">
                            <span className="foa-machine-name">{m.name}</span>
                            <span className="foa-machine-code">{m.code}</span>
                          </div>
                          <div className="foa-machine-right">
                            <span className="foa-machine-pct">
                              {formatPct(m.utilization_pct)}
                            </span>
                            <span className="foa-machine-sub">
                              {formatHours(m.completed_hours)} hrs actual
                              {m.scheduled_hours > 0
                                ? ` · ${formatHours(m.scheduled_hours)} hrs sched.`
                                : ''}
                              {m.available_hours !== null
                                ? ` · ${formatHours(m.available_hours)} hrs avail.`
                                : ''}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function CashCollectionsPanel({ rawCollections = [], periodLabel = '' }) {
  const { cash } = useMemo(() => {
    let cashTotal = 0;
    for (const row of Array.isArray(rawCollections) ? rawCollections : []) {
      const method = String(row?.payment_method || row?.label || '').toLowerCase();
      const val = Number(row?.amount ?? row?.value ?? 0);
      if (!Number.isFinite(val) || val < 0) continue;
      if (method === 'cash') cashTotal += val;
    }
    return { cash: cashTotal };
  }, [rawCollections]);

  return (
    <section className="foa-card" aria-label="Cash Collections">
      <div className="foa-head">
        <div>
          <h3 className="foa-title">Cash Collections</h3>
          <p className="foa-subtitle">
            Verified cash payments received{periodLabel ? ` · ${periodLabel}` : ''}
          </p>
        </div>
        {cash > 0 && (
          <div className="foa-kpi">
            <strong className="foa-kpi-val">{formatINR(cash)}</strong>
            <span className="foa-kpi-meta">Total collected</span>
          </div>
        )}
      </div>

      <div className="foa-body foa-body--collections">
        {cash === 0 ? (
          <div className="foa-empty">
            <p className="foa-empty-title">No verified cash payments collected</p>
            <p className="foa-empty-sub">
              Totals appear here once cash payments are recorded and verified.
            </p>
          </div>
        ) : (
          <>
            <div className="foa-split-bar" role="img" aria-label={`Cash ${formatINR(cash)}`}>
              <div className="foa-split-seg foa-split-seg--cash" style={{ width: '100%' }} />
            </div>

            <div className="foa-method-list">
              <div className="foa-method-row">
                <span className="foa-method-label">
                  <span className="foa-method-dot foa-method-dot--cash" aria-hidden="true" />
                  Cash
                </span>
                <span className="foa-method-right">
                  <strong className="foa-method-amt">{formatINR(cash)}</strong>
                  <span className="foa-method-pct">100%</span>
                </span>
              </div>
            </div>

            <p className="foa-footnote">
              Includes verified, non-reversed cash payments only. Excludes unpaid invoices.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export default function FleetOpsAnalytics({
  utilization = [],
  collections = [],
  periodLabel = '',
}) {
  return (
    <div className="foa-grid">
      <EquipmentUtilizationPanel rows={utilization} periodLabel={periodLabel} />
      <CashCollectionsPanel rawCollections={collections} periodLabel={periodLabel} />
    </div>
  );
}
