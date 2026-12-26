import { useMemo, useState } from 'react';
import Loading from './Loading';
import ViewToggle from './ViewToggle';
import { EmptyState, ErrorState } from './StateMessage';

const GROUP_PRIORITY = [
  'status',
  'booking_status',
  'claim_status',
  'payment_status',
  'availability_status',
  'availability',
  'equipment_type',
  'category',
  'crop',
  'payment_method',
  'village_name',
  'district',
];

function formatGroupLabel(raw) {
  if (raw === null || raw === undefined || raw === '') return 'Unassigned';
  return String(raw)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function DataTable({
  columns = [],
  rows = [],
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No records yet',
  emptyDescription = 'Connect this module to the backend API to display live records.',
  emptyIcon,
  keyField = 'id',
  enableViewToggle = false,
  defaultView = 'table',
  view: controlledView,
  onViewChange,
}) {
  const [internalView, setInternalView] = useState(defaultView);
  const currentView = controlledView ?? internalView;
  const setView = onViewChange ?? setInternalView;

  const { groupKey, groupedRows, titleCol, actionCol, metaCols, showInlineToggle } = useMemo(() => {
    const isAction = (col) =>
      String(col.key).toLowerCase() === 'actions' ||
      String(col.label).toLowerCase() === 'actions';

    const foundAction = columns.find(isAction) || null;
    const dataCols = columns.filter((col) => !isAction(col));
    const foundTitle = dataCols[0] || null;

    // Pick best status/category column that actually exists on the rows
    const detectedKey =
      GROUP_PRIORITY.find(
        (key) =>
          columns.some((col) => col.key === key) &&
          rows.some((r) => r[key] !== undefined && r[key] !== null && r[key] !== '')
      ) || null;

    const shouldShowInline = Boolean(enableViewToggle) && controlledView === undefined;

    const groups = new Map();
    rows.forEach((row, rowIndex) => {
      const label = detectedKey ? formatGroupLabel(row[detectedKey]) : 'All Records';
      if (!groups.has(label)) {
        groups.set(label, []);
      }
      groups.get(label).push({ row, rowIndex });
    });

    const meta = dataCols.filter(
      (col) => col !== foundTitle && col.key !== detectedKey
    );

    return {
      groupKey: detectedKey,
      groupedRows: Array.from(groups.entries()),
      titleCol: foundTitle,
      actionCol: foundAction,
      metaCols: meta,
      showInlineToggle: shouldShowInline,
    };
  }, [columns, rows, enableViewToggle, controlledView]);

  if (loading) {
    return <Loading message="Loading records..." />;
  }

  if (error) {
    return (
      <ErrorState
        title="Could not load records"
        description={error}
        onRetry={onRetry}
      />
    );
  }

  if (!rows.length) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        icon={emptyIcon}
      />
    );
  }

  const renderCell = (col, row, rowIndex) =>
    col.render ? col.render(row, rowIndex) : row[col.key] ?? '—';

  const activeView = controlledView !== undefined || enableViewToggle ? currentView : 'table';

  return (
    <div className="dt-container">
      {showInlineToggle && (
        <div className="dt-toolbar">
          <ViewToggle view={activeView} onChange={setView} />
        </div>
      )}

      {activeView === 'table' ? (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col.key} style={col.headerStyle}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={row[keyField] ?? rowIndex}>
                  {columns.map((col) => (
                    <td key={col.key} style={col.cellStyle}>
                      {renderCell(col, row, rowIndex)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className={`kanban-board ${groupKey ? '' : 'kanban-single-grid'}`}
          role="region"
          aria-label="Kanban board view"
        >
          {groupedRows.map(([label, items], colIdx) => (
            <div key={label} className="kanban-column" style={{ '--col-i': colIdx }}>
              <div className="kanban-column-header">
                <span className="kanban-column-title">{label}</span>
                <span className="kanban-column-count">{items.length}</span>
              </div>

              <div className="kanban-column-body">
                {items.map(({ row, rowIndex }, cardIdx) => (
                  <article
                    key={row[keyField] ?? rowIndex}
                    className="kanban-card"
                    style={{ '--card-i': cardIdx }}
                  >
                    {titleCol && (
                      <div className="kanban-card-title">
                        {renderCell(titleCol, row, rowIndex)}
                      </div>
                    )}

                    {metaCols.length > 0 && (
                      <dl className="kanban-card-meta">
                        {metaCols.slice(0, 6).map((col) => (
                          <div key={col.key} className="kanban-meta-row">
                            <dt>{col.label}</dt>
                            <dd>{renderCell(col, row, rowIndex)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}

                    {actionCol && (
                      <div className="kanban-card-actions">
                        {renderCell(actionCol, row, rowIndex)}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
