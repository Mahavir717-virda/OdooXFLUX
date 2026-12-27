import { Outlet } from 'react-router-dom';
import ReverbNavbar from '../components/ReverbNavbar';
import DhartiAiAssistant from '../components/DhartiAiAssistant';
import '../styles/reverb-navbar.css';

export default function DashboardLayout() {
  return (
    <div className="reverb-dashboard-page">
      <div className="dashboard-farm-bg" aria-hidden="true" />
      <ReverbNavbar />
      <main className="app-content">
        <Outlet />
      </main>
      <DhartiAiAssistant />
    </div>
  );
}
