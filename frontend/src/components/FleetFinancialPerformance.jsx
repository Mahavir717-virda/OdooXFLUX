import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import './FleetFinancialPerformance.css';

const CATEGORY_LABELS = {
  tractor: 'Tractor',
  combine_harvester: 'Combine Harvester',
  seed_drill: 'Seed Drill',
  straw_reaper: 'Straw Reaper',
  rotavator: 'Rotavator',
  sprayer: 'Sprayer',
  water_pump: 'Water Pump',
};

const TOP_LIMIT = 5;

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

function getCategoryLabel(type) {
  if (!type) return 'Uncategorized';
  const key = String(type).toLowerCase();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function groupByEquipmentType(rows, valueKey, includeCostBreakdown = false) {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const rawVal = row?.[valueKey];
    const hasValue = rawVal !== undefined && rawVal !== null && rawVal !== '';
    const amount = hasValue && Number.isFinite(Number(rawVal)) ? Number(rawVal) : 0;

    // Group strictly by equipment_type; fall back only if missing
    const typeKey = row?.equipment_type
      ? String(row.equipment_type).toLowerCase()
      : 'uncategorized';

    if (!map.has(typeKey)) {
      map.set(typeKey, {
        equipment_type: typeKey,
        label: getCategoryLabel(typeKey),
        total: 0,
        fuel_total: 0,
        maintenance_total: 0,
        hasAnyRecord: false,
        machines: [],
      });
    }

    const bucket = map.get(typeKey);
    bucket.total += amount;
    if (hasValue) bucket.hasAnyRecord = true;

    const fuel = includeCostBreakdown ? Number(row?.fuel_cost ?? 0) : 0;
    const maintenance = includeCostBreakdown ? Number(row?.maintenance_cost ?? 0) : 0;
    if (includeCostBreakdown) {
      bucket.fuel_total += Number.isFinite(fuel) ? fuel : 0;
      bucket.maintenance_total += Number.isFinite(maintenance) ? maintenance : 0;
    }

    bucket.machines.push({
      id: row?.id,
      name: row?.equipment_name || row?.name || 'Unnamed Machine',
      code: row?.code || (row?.id != null ? `#${row.id}` : '—'),
      amount,
      fuel_cost: includeCostBreakdown && Number.isFinite(fuel) ? fuel : null,
      maintenance_cost:
        includeCostBreakdown && Number.isFinite(maintenance) ? maintenance : null,
    });
  }

  return Array.from(map.values())
    .map((bucket) => ({
      ...bucket,
      machines: [...bucket.machines].sort((a, b) => b.amount - a.amount || a.id - b.id),
    }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

function FinancialPanel({
  title,
  subtitle,
  categories,
  totalAmount,
  tone,
  showZero,
  isCostPanel = false,
}) {
  const [showAll, setShowAll] = useState(false);
  const [expandedKey, setExpandedKey] = useState(null);

  const filtered = useMemo(
    () => (showZero ? categories : categories.filter((c) => Math.abs(c.total) > 0.004)),
    [categories, showZero]
  );

  const visible = showAll ? filtered : filtered.slice(0, TOP_LIMIT);
  const hiddenCount = Math.max(0, filtered.length - TOP_LIMIT);
  const maxVal = Math.max(...filtered.map((c) => c.total), 1);

  const toggleExpand = (key) => {
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  return (
    <div className="ffp-panel">
      <div className="ffp-panel-head">
        <div>
          <h4 className="ffp-panel-title">{title}</h4>
          <p className="ffp-panel-subtitle">{subtitle}</p>
        </div>
        <div className={`ffp-panel-total ffp-panel-total--${tone}`}>
          {formatINR(totalAmount)}
        </div>
      </div>

      <div className="ffp-panel-body">
        {visible.length === 0 ? (
          <div className="ffp-empty">
            <p className="ffp-empty-title">No recorded {isCostPanel ? 'costs' : 'income'} in this period</p>
            <p className="ffp-empty-sub">
              {categories.length > 0 && !showZero
                ? 'All categories currently have zero activity. Toggle "Show zero-value" above to inspect them.'
                : 'Values will appear here once transactions are recorded for this date range.'}
            </p>
          </div>
        ) : (
          <div className="ffp-list">
            {visible.map((cat) => {
              const pct = cat.total > 0 ? Math.max(2, Math.min(100, (cat.total / maxVal) * 100)) : 0;
              const isExpanded = expandedKey === cat.equipment_type;
              return (
                <div key={cat.equipment_type} className="ffp-cat">
                  <button
                    type="button"
                    className="ffp-cat-btn"
                    onClick={() => toggleExpand(cat.equipment_type)}
                    aria-expanded={isExpanded}
                  >
                    <div className="ffp-cat-top">
                      <span className="ffp-cat-left">
                        <span className="ffp-chevron" aria-hidden="true">
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </span>
                        <span className="ffp-cat-name">{cat.label}</span>
                        <span className="ffp-cat-count">
                          {cat.machines.length} {cat.machines.length === 1 ? 'machine' : 'machines'}
                        </span>
                      </span>
                      <span className={`ffp-cat-amount${cat.total === 0 ? ' ffp-cat-amount--zero' : ''}`}>
                        {formatINR(cat.total)}
                      </span>
                    </div>
                    <div className="ffp-bar-track">
                      <div
                        className={`ffp-bar-fill ffp-bar-fill--${tone}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="ffp-machines">
                      {cat.machines.map((m) => (
                        <div key={m.id ?? `${cat.equipment_type}-${m.code}`} className="ffp-machine-row">
                          <div className="ffp-machine-id">
                            <span className="ffp-machine-name">{m.name}</span>
                            <span className="ffp-machine-code">{m.code}</span>
                          </div>
                          <div className="ffp-machine-right">
                            <span className="ffp-machine-amount">{formatINR(m.amount)}</span>
                            {isCostPanel && (m.fuel_cost > 0 || m.maintenance_cost > 0) && (
                              <span className="ffp-machine-breakdown">
                                Fuel {formatINR(m.fuel_cost)} · Maint. {formatINR(m.maintenance_cost)}
                              </span>
                            )}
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

        {hiddenCount > 0 && (
          <div className="ffp-panel-foot">
            <button
              type="button"
              className="ffp-link-btn"
              onClick={() => setShowAll((prev) => !prev)}
            >
              {showAll ? `Show top ${TOP_LIMIT}` : `View all (${filtered.length} categories)`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function FleetFinancialPerformance({
  incomeByMachine = [],
  runningCostByMachine = [],
  periodLabel = '',
}) {
  const [showZero, setShowZero] = useState(false);

  const incomeCategories = useMemo(
    () => groupByEquipmentType(incomeByMachine, 'income', false),
    [incomeByMachine]
  );
  const costCategories = useMemo(
    () => groupByEquipmentType(runningCostByMachine, 'cost', true),
    [runningCostByMachine]
  );

  const totalIncome = useMemo(
    () => incomeCategories.reduce((sum, c) => sum + c.total, 0),
    [incomeCategories]
  );
  const totalRunningCost = useMemo(
    () => costCategories.reduce((sum, c) => sum + c.total, 0),
    [costCategories]
  );
  const netOperating = totalIncome - totalRunningCost;

  const hasZeroCategories =
    incomeCategories.some((c) => Math.abs(c.total) <= 0.004) ||
    costCategories.some((c) => Math.abs(c.total) <= 0.004);

  return (
    <section className="ffp-section" aria-label="Fleet Financial Performance">
      <div className="ffp-head">
        <div>
          <h3 className="ffp-title">Fleet Financial Performance</h3>
          <p className="ffp-subtitle">
            Category-level income and running cost{periodLabel ? ` · ${periodLabel}` : ''}. Click any category to inspect individual machines.
          </p>
        </div>
        {hasZeroCategories && (
          <button
            type="button"
            className={`ffp-toggle-btn${showZero ? ' ffp-toggle-btn--active' : ''}`}
            onClick={() => setShowZero((prev) => !prev)}
            aria-pressed={showZero}
          >
            {showZero ? 'Hide zero-value' : 'Show zero-value'}
          </button>
        )}
      </div>

      {/* Compact financial summary strip */}
      <div className="ffp-totals">
        <div className="ffp-total-cell">
          <span className="ffp-total-label">Total Income</span>
          <strong className="ffp-total-num ffp-total-num--income">
            {formatINR(totalIncome)}
          </strong>
          <span className="ffp-total-note">Non-cancelled invoiced bookings</span>
        </div>
        <div className="ffp-total-cell">
          <span className="ffp-total-label">Total Running Cost</span>
          <strong className="ffp-total-num ffp-total-num--cost">
            {formatINR(totalRunningCost)}
          </strong>
          <span className="ffp-total-note">Fuel &amp; maintenance expenses</span>
        </div>
        <div className="ffp-total-cell">
          <span className="ffp-total-label">Net Operating Amount</span>
          <strong
            className={`ffp-total-num ${
              netOperating < 0 ? 'ffp-total-num--cost' : 'ffp-total-num--income'
            }`}
          >
            {formatINR(netOperating)}
          </strong>
          <span className="ffp-total-note">
            Income minus running cost (before wages &amp; overheads)
          </span>
        </div>
      </div>

      {/* Two balanced analytical panels */}
      <div className="ffp-grid">
        <FinancialPanel
          title="Income by Equipment"
          subtitle="Grouped by equipment category"
          categories={incomeCategories}
          totalAmount={totalIncome}
          tone="income"
          showZero={showZero}
        />
        <FinancialPanel
          title="Running Cost by Equipment"
          subtitle="Fuel & maintenance by category"
          categories={costCategories}
          totalAmount={totalRunningCost}
          tone="cost"
          showZero={showZero}
          isCostPanel
        />
      </div>
    </section>
  );
}
