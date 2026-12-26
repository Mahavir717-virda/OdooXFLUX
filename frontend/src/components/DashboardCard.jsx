export default function DashboardCard({ title, value, helper, icon: Icon }) {
  return (
    <div className="stat-card">
      <div>
        <p className="stat-label">{title}</p>
        <p className="stat-value">{value}</p>
        {helper && <p className="stat-helper">{helper}</p>}
      </div>
      {Icon && (
        <div className="stat-icon" aria-hidden="true">
          <Icon size={20} />
        </div>
      )}
    </div>
  );
}
