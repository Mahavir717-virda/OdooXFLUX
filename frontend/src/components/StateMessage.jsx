import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import Button from './Button';

export function EmptyState({
  title = 'No records available',
  description = 'Data will appear here once connected to the backend API.',
  icon: Icon = Inbox,
  actionLabel,
  onAction,
}) {
  return (
    <div className="state-container">
      <div className="state-icon">
        <Icon size={22} aria-hidden="true" />
      </div>
      <h3 className="state-title">{title}</h3>
      <p className="state-description">{description}</p>
      {actionLabel && onAction && (
        <Button variant="outline" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  description = 'Something went wrong while communicating with the backend server.',
  onRetry,
}) {
  return (
    <div className="state-container" role="alert">
      <div className="state-icon error">
        <AlertCircle size={22} aria-hidden="true" />
      </div>
      <h3 className="state-title">{title}</h3>
      <p className="state-description">{description}</p>
      {onRetry && (
        <Button variant="outline" size="sm" icon={RefreshCw} onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;

  return (
    <div className="error-banner" role="alert">
      <div className="error-banner-body">
        <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="danger" size="sm" icon={RefreshCw} onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
