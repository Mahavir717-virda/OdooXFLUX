import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import DashboardLayout from './layouts/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';

import Dashboard from './pages/Dashboard';
import Farmers from './pages/Farmers';
import Villages from './pages/Villages';
import Equipment from './pages/Equipment';
import Operators from './pages/Operators';
import Bookings from './pages/Bookings';
import Scheduling from './pages/Scheduling';
import WorkTracking from './pages/WorkTracking';
import ToolRentals from './pages/ToolRentals';
import Maintenance from './pages/Maintenance';
import FuelRecords from './pages/FuelRecords';
import Billing from './pages/Billing';
import Payments from './pages/Payments';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Login from './pages/Login';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Dashboard />} />
            <Route path="/farmers" element={<Farmers />} />
            <Route path="/villages" element={<Villages />} />
            <Route path="/equipment" element={<Equipment />} />
            <Route path="/operators" element={<Operators />} />
            <Route path="/bookings" element={<Bookings />} />
            <Route path="/schedule" element={<Scheduling />} />
            <Route path="/work-tracking" element={<WorkTracking />} />
            <Route path="/tool-rentals" element={<ToolRentals />} />
            <Route path="/maintenance" element={<Maintenance />} />
            <Route path="/fuel-records" element={<FuelRecords />} />
            <Route path="/invoices" element={<Billing />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
