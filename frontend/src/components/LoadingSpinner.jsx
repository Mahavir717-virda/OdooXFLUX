export default function LoadingSpinner({ dark = false, label = 'Loading...' }) {
  return (
    <span
      className={`inline-spinner ${dark ? 'dark' : ''}`}
      role="status"
      aria-label={label}
    />
  );
}
