const VARIANT_MAP = {
  active: 'success',
  available: 'success',
  completed: 'success',
  confirmed: 'success',
  paid: 'success',
  approved: 'success',
  disbursed: 'success',
  returned: 'success',
  operational: 'success',
  pending: 'warning',
  scheduled: 'info',
  booked: 'info',
  en_route: 'info',
  'in progress': 'info',
  in_progress: 'info',
  in_use: 'info',
  checked_out: 'info',
  rented: 'info',
  assigned: 'info',
  submitted: 'info',
  partial: 'warning',
  maintenance: 'warning',
  'under maintenance': 'warning',
  on_leave: 'warning',
  overdue: 'danger',
  cancelled: 'danger',
  rejected: 'danger',
  unavailable: 'danger',
  unpaid: 'danger',
  retired: 'neutral',
  draft: 'neutral',
  inactive: 'neutral',
};

export default function StatusBadge({ status, variant, showDot = true }) {
  const normalized = typeof status === 'string' ? status.toLowerCase() : '';
  const resolvedVariant = variant || VARIANT_MAP[normalized] || 'neutral';
  const displayStatus =
    typeof status === 'string'
      ? status.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
      : status;

  return (
    <span className={`status-badge status-${resolvedVariant}`}>
      {showDot && <span className="status-dot" aria-hidden="true" />}
      {displayStatus}
    </span>
  );
}
