import { BarChart3, Download, Tractor, IndianRupee, Fuel, Users } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DashboardCard from '../components/DashboardCard';
import { EmptyState } from '../components/StateMessage';
import InputField from '../components/InputField';
import { endpoints } from '../services/api';

const REPORT_TYPES = [
  {
    title: 'Equipment Utilization',
    description: 'Hours worked, idle days, and revenue generated per machine.',
    icon: Tractor,
  },
  {
    title: 'Revenue & Collections',
    description: 'Invoiced amounts, payments received, and pending dues.',
    icon: IndianRupee,
  },
  {
    title: 'Fuel Expense Summary',
    description: 'Diesel usage trends and cost breakdown by equipment.',
    icon: Fuel,
  },
  {
    title: 'Farmer & Village Summary',
    description: 'Booking volume and area covered by farmer and village.',
    icon: Users,
  },
];

export default function Reports() {
  return (
    <div className="page">
      <PageHeader
        title="Reports"
        description="Operational and financial summaries for Dharti Agri Rentals."
        apiEndpoint={endpoints.reports}
        actions={
          <Button variant="outline" icon={Download} disabled>
            Export Report
          </Button>
        }
      />

      <div className="grid-2">
        {REPORT_TYPES.map((report) => (
          <DashboardCard
            key={report.title}
            title={report.title}
            value="—"
            helper={report.description}
            icon={report.icon}
          />
        ))}
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Report Preview</h3>
            <p className="card-subtitle">Select date range and report type once API is connected</p>
          </div>
          <div className="filter-bar">
            <InputField
              name="reportType"
              as="select"
              options={REPORT_TYPES.map((r) => r.title)}
              disabled
            />
            <InputField name="startDate" type="date" disabled />
            <InputField name="endDate" type="date" disabled />
          </div>
        </div>
        <EmptyState
          icon={BarChart3}
          title="No report data loaded"
          description="Connect the reports API to generate live summaries, tables, and exports."
        />
      </section>
    </div>
  );
}
