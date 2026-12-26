import { Info } from 'lucide-react';

export default function PageHeader({
  title,
  description,
  actions,
  showApiNotice = false,
  apiEndpoint,
}) {
  return (
    <>
      <div className="page-header">
        <div className="page-header-text">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>

      {showApiNotice && (
        <div className="api-notice" role="note">
          <Info size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>
            This screen connects to <code>{apiEndpoint}</code> when the backend module is available.
          </span>
        </div>
      )}
    </>
  );
}
