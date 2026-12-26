import { useState } from 'react';
import Loading from './Loading';
import Button from './Button';
import { EmptyState, ErrorState } from './StateMessage';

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
  pageSize = 10,
}) {
  const [page, setPage] = useState(1);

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

  const showPagination = pageSize > 0 && rows.length > pageSize;
  const totalPages = showPagination ? Math.ceil(rows.length / pageSize) : 1;
  const currentPage = Math.min(page, totalPages);
  const start = showPagination ? (currentPage - 1) * pageSize : 0;
  const visibleRows = showPagination ? rows.slice(start, start + pageSize) : rows;

  return (
    <div>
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
                {columns.map((col) => (
                  <td key={col.key} style={col.cellStyle}>
                    {col.render ? col.render(row, start + rowIndex) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showPagination && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 16px',
            borderTop: '1px solid var(--color-border)',
            flexWrap: 'wrap',
            fontSize: 13,
            color: 'var(--color-text-secondary)',
          }}
        >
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
    </div>
  );
}
