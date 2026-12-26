import { AlertCircle, CheckCircle2, Inbox, RefreshCw, X } from 'lucide-react';
import Button from './Button';

export function EmptyState({
  title = 'No records available',
  description = 'Data will appear here once records are added or loaded from the backend API.',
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

export function ErrorBanner({ message, onRetry, onClose }) {
  if (!message) return null;

  return (
    <div className="error-banner" role="alert">
      <div className="error-banner-body">
        <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>{message}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {onRetry && (
          <Button variant="danger" size="sm" icon={RefreshCw} onClick={onRetry}>
            Retry
          </Button>
        )}
        {onClose && (
          <button
            type="button"
            className="banner-close"
            onClick={onClose}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

export function SuccessBanner({ message, onClose }) {
  if (!message) return null;

  return (
    <div className="success-banner" role="status">
      <div className="banner-body">
        <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
        <span>{message}</span>
      </div>
      {onClose && (
        <button
          type="button"
          className="banner-close"
          onClick={onClose}
          aria-label="Dismiss message"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
