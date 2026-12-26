import { useMemo, useState } from 'react';
import Loading from './Loading';
import Button from './Button';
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
  emptyDescription = 'No records match the current filters or none have been added yet.',
  emptyIcon,
  keyField = 'id',
  enableViewToggle = false,
  defaultView = 'table',
  view: controlledView,
  onViewChange,
  pageSize = 10,
}) {
  const [internalView, setInternalView] = useState(defaultView);
  const [page, setPage] = useState(1);

  const currentView = controlledView ?? internalView;
  const setView = onViewChange ?? setInternalView;

  const { groupKey, groupedRows, titleCol, actionCol, metaCols, showInlineToggle } = useMemo(() => {
    const isAction = (col) =>
      String(col.key).toLowerCase() === 'actions' ||
      String(col.label).toLowerCase() === 'actions';

    const foundAction = columns.find(isAction) || null;
    const dataCols = columns.filter((col) => !isAction(col));
    const foundTitle = dataCols[0] || null;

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

  const showKanban = enableViewToggle && currentView === 'kanban';
  const showPagination = !showKanban && pageSize > 0 && rows.length > pageSize;
  const totalPages = showPagination ? Math.ceil(rows.length / pageSize) : 1;
  const currentPage = Math.min(page, totalPages);
  const start = showPagination ? (currentPage - 1) * pageSize : 0;
  const visibleRows = showPagination ? rows.slice(start, start + pageSize) : rows;

  return (
    <div>
      {showInlineToggle && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '12px 16px 0' }}>
          <ViewToggle view={currentView} onChange={setView} />
        </div>
      )}

      {showKanban ? (
        <div className="kanban-board">
          {groupedRows.map(([groupLabel, items]) => (
            <div key={groupLabel} className="kanban-column">
              <div className="kanban-column-header">
                <span className="kanban-column-title">{groupLabel}</span>
                <span className="kanban-column-count">{items.length}</span>
              </div>
              <div className="kanban-column-body">
                {items.map(({ row, rowIndex }) => (
                  <div key={row[keyField] ?? rowIndex} className="kanban-card">
                    {titleCol && (
                      <div className="kanban-card-title">
                        {titleCol.render ? titleCol.render(row, rowIndex) : row[titleCol.key] ?? '—'}
                      </div>
                    )}
                    <div className="kanban-card-meta">
                      {metaCols.map((col) => (
                        <div key={col.key} className="kanban-card-row">
                          <span className="kanban-card-label">{col.label}</span>
                          <span className="kanban-card-value">
                            {col.render ? col.render(row, rowIndex) : row[col.key] ?? '—'}
                          </span>
                        </div>
                      ))}
                      {groupKey && !metaCols.some((c) => c.key === groupKey) && (
                        <div className="kanban-card-row">
                          <span className="kanban-card-label">
                            {columns.find((c) => c.key === groupKey)?.label || 'Group'}
                          </span>
                          <span className="kanban-card-value">
                            {(() => {
                              const gc = columns.find((c) => c.key === groupKey);
                              return gc?.render ? gc.render(row, rowIndex) : formatGroupLabel(row[groupKey]);
                            })()}
                          </span>
                        </div>
                      )}
                    </div>
                    {actionCol && (
                      <div className="kanban-card-actions">
                        {actionCol.render ? actionCol.render(row, rowIndex) : null}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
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
                {visibleRows.map((row, rowIndex) => (
                  <tr key={row[keyField] ?? start + rowIndex}>
                    {columns.map((col) => {
                      const content = col.render
                        ? col.render(row, start + rowIndex)
                        : row[col.key] ?? '—';
                      const isMutedDash =
                        content === '—' || content === '' || content === null || content === undefined;
                      return (
                        <td
                          key={col.key}
                          className={isMutedDash ? 'cell-muted' : undefined}
                          style={col.cellStyle}
                        >
                          {isMutedDash ? '—' : content}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {showPagination && (
            <div className="table-pagination">
              <span>
                Showing {start + 1}–{Math.min(start + pageSize, rows.length)} of {rows.length}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Prev
                </Button>
                <span>
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
