import { Plus, Fuel } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import DashboardCard from '../components/DashboardCard';
import { endpoints } from '../services/api';

const COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'equipment', label: 'Equipment' },
  { key: 'operator', label: 'Operator' },
  { key: 'liters', label: 'Quantity (L)' },
  { key: 'ratePerLiter', label: 'Rate / L' },
  { key: 'totalAmount', label: 'Total Amount' },
  { key: 'meterReading', label: 'Meter Reading' },
];

export default function FuelRecords() {
  return (
    <div className="page">
      <PageHeader
        title="Fuel Records"
        description="Monitor diesel refills, fuel consumption per machine, and monthly fuel spend."
        apiEndpoint={endpoints.fuelRecords}
        actions={
          <Button variant="primary" icon={Plus} disabled>
            Add Fuel Entry
          </Button>
        }
      />

      <div className="grid-3">
        <DashboardCard title="Fuel Used (This Month)" value="—" helper="Liters logged" icon={Fuel} />
        <DashboardCard title="Total Fuel Cost" value="—" helper="Connected to fuel API" icon={Fuel} />
        <DashboardCard title="Avg. Efficiency" value="—" helper="Liters per hour" icon={Fuel} />
      </div>

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="equipmentFilter"
              as="select"
              placeholder="All Equipment"
              options={[]}
              disabled
            />
            <InputField name="fromDate" type="date" disabled />
            <InputField name="toDate" type="date" disabled />
          </div>
        </div>
        <DataTable
          columns={COLUMNS}
          rows={[]}
          emptyIcon={Fuel}
          emptyTitle="No fuel records yet"
          emptyDescription="Fuel refill entries will appear here once connected to the backend API."
        />
      </section>
    </div>
  );
}
