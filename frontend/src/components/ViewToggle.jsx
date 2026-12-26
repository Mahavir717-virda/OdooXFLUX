import { Columns3, LayoutList } from 'lucide-react';

export default function ViewToggle({ view, onChange }) {
  return (
    <div className="dt-view-switch" role="group" aria-label="View mode">
      <button
        type="button"
        className={`dt-view-btn ${view === 'table' ? 'active' : ''}`}
        onClick={() => onChange('table')}
        aria-pressed={view === 'table'}
      >
        <LayoutList size={15} aria-hidden="true" />
        <span>Table</span>
      </button>
      <button
        type="button"
        className={`dt-view-btn ${view === 'kanban' ? 'active' : ''}`}
        onClick={() => onChange('kanban')}
        aria-pressed={view === 'kanban'}
      >
        <Columns3 size={15} aria-hidden="true" />
        <span>Kanban</span>
      </button>
    </div>
  );
}
