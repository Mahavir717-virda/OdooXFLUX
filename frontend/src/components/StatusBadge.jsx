const VARIANT_MAP = {
  active: 'success',
  available: 'success',
  completed: 'success',
  paid: 'success',
  operational: 'success',
  pending: 'warning',
  scheduled: 'info',
  'in progress': 'info',
  rented: 'info',
  assigned: 'info',
  partial: 'warning',
  maintenance: 'warning',
  'under maintenance': 'warning',
  overdue: 'danger',
  cancelled: 'danger',
  unavailable: 'danger',
  unpaid: 'danger',
  draft: 'neutral',
  inactive: 'neutral',
};

export default function StatusBadge({ status, variant, showDot = true }) {
  const normalized = typeof status === 'string' ? status.toLowerCase() : '';
  const resolvedVariant = variant || VARIANT_MAP[normalized] || 'neutral';

  return (
    <span className={`status-badge status-${resolvedVariant}`}>
      {showDot && <span className="status-dot" aria-hidden="true" />}
      {status}
    </span>
  );
}
