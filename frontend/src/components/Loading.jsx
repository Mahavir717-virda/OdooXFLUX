export default function Loading({ message = 'Loading data...' }) {
  return (
    <div className="state-container" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p className="state-description">{message}</p>
    </div>
  );
}
