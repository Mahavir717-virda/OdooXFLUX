import './FleetAvailabilityBoard.css';

const CATEGORY_LABELS = {
  tractor: 'Tractor',
  seed_drill: 'Seed Drill',
  combine_harvester: 'Combine Harvester',
  straw_reaper: 'Straw Reaper',
};

function segmentWidth(count, total) {
  if (!total || count <= 0) return '0%';
  return `${(count / total) * 100}%`;
}

export default function FleetAvailabilityBoard({ fleetSummary = [], operatorPool = null }) {
  const rows = Array.isArray(fleetSummary) ? fleetSummary : [];

  // Reconcile top summary strictly from live category rows so totals never drift.
  const totals = rows.reduce(
    (acc, item) => ({
      total: acc.total + Number(item.total ?? 0),
      available: acc.available + Number(item.available ?? 0),
      busy: acc.busy + Number(item.busy ?? 0),
      maintenance: acc.maintenance + Number(item.maintenance ?? 0),
    }),
    { total: 0, available: 0, busy: 0, maintenance: 0 }
  );

  const opTotal = operatorPool ? Number(operatorPool.total_operators ?? 0) : null;
  const opAvailable = operatorPool ? Number(operatorPool.available_operators ?? 0) : null;
  const opBusy = operatorPool ? Number(operatorPool.busy_operators ?? 0) : null;

  return (
    <section className="fleet-board" aria-label="Fleet Availability">
      <div className="fleet-board-head">
        <div>
          <h3 className="fleet-board-title">Fleet Availability</h3>
          <p className="fleet-board-subtitle">Equipment status across all categories</p>
        </div>
        <div className="fleet-legend" aria-hidden="true">
          <span className="fleet-legend-item">
            <span className="fleet-dot fleet-dot--available" />
            Available
          </span>
          <span className="fleet-legend-item">
            <span className="fleet-dot fleet-dot--busy" />
            Busy
          </span>
          <span className="fleet-legend-item">
            <span className="fleet-dot fleet-dot--maintenance" />
            Maintenance
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="fleet-empty">
          Equipment availability data is currently unavailable. Click Refresh to retry.
        </div>
      ) : (
        <div className="fleet-board-body">
          <div className="fleet-summary">
            <div className="fleet-summary-item">
              <span className="fleet-summary-label">Available</span>
              <span className="fleet-summary-figure">
                <strong className="fleet-summary-value fleet-summary-value--available">
                  {totals.available}
                </strong>
                <span className="fleet-summary-of">of {totals.total}</span>
              </span>
            </div>
            <div className="fleet-summary-item">
              <span className="fleet-summary-label">Currently In Use</span>
              <span className="fleet-summary-figure">
                <strong className="fleet-summary-value fleet-summary-value--busy">
                  {totals.busy}
                </strong>
                <span className="fleet-summary-of">machines</span>
              </span>
            </div>
            <div className="fleet-summary-item">
              <span className="fleet-summary-label">Under Maintenance</span>
              <span className="fleet-summary-figure">
                <strong className="fleet-summary-value fleet-summary-value--maintenance">
                  {totals.maintenance}
                </strong>
                <span className="fleet-summary-of">machines</span>
              </span>
            </div>
          </div>

          <div className="fleet-categories">
            {rows.map((item) => {
              const total = Number(item.total ?? 0);
              const available = Number(item.available ?? 0);
              const busy = Number(item.busy ?? 0);
              const maintenance = Number(item.maintenance ?? 0);
              const label = CATEGORY_LABELS[item.equipment_type] || item.label || item.equipment_type;

              return (
                <div className="fleet-row" key={item.equipment_type}>
                  <div className="fleet-row-top">
                    <div className="fleet-row-left">
                      <span className="fleet-row-name">{label}</span>
                      <span className="fleet-row-meta">
                        Total {total} &middot; Busy {busy} &middot; Maintenance {maintenance}
                      </span>
                    </div>
                    <div className="fleet-row-ratio">
                      {available} / {total} <span>available</span>
                    </div>
                  </div>
                  <div
                    className="fleet-bar"
                    role="img"
                    aria-label={`${label}: ${available} available, ${busy} busy, ${maintenance} under maintenance out of ${total}`}
                  >
                    {available > 0 && (
                      <span
                        className="fleet-seg fleet-seg--available"
                        style={{ width: segmentWidth(available, total) }}
                      />
                    )}
                    {busy > 0 && (
                      <span
                        className="fleet-seg fleet-seg--busy"
                        style={{ width: segmentWidth(busy, total) }}
                      />
                    )}
                    {maintenance > 0 && (
                      <span
                        className="fleet-seg fleet-seg--maintenance"
                        style={{ width: segmentWidth(maintenance, total) }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="fleet-operators">
        <div className="fleet-operators-head">
          <h4 className="fleet-operators-title">Operators Availability</h4>
          <p className="fleet-operators-meta">
            {operatorPool
              ? `Total active ${opTotal} · Assigned ${opBusy}`
              : 'Operator availability unavailable'}
          </p>
        </div>
        <div className="fleet-operators-meter">
          {operatorPool ? (
            <>
              <div className="fleet-operators-ratio-row">
                <span>
                  <strong>{opAvailable} / {opTotal}</strong> available
                </span>
                <span>{opBusy} currently assigned</span>
              </div>
              <div
                className="fleet-bar"
                role="img"
                aria-label={`Operators: ${opAvailable} available, ${opBusy} assigned out of ${opTotal}`}
              >
                {opAvailable > 0 && (
                  <span
                    className="fleet-seg fleet-seg--available"
                    style={{ width: segmentWidth(opAvailable, opTotal) }}
                  />
                )}
                {opBusy > 0 && (
                  <span
                    className="fleet-seg fleet-seg--busy"
                    style={{ width: segmentWidth(opBusy, opTotal) }}
                  />
                )}
              </div>
            </>
          ) : (
            <span className="fleet-operators-meta">—</span>
          )}
        </div>
      </div>
    </section>
  );
}
