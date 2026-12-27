import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import DhartiAiAssistant from '../components/DhartiAiAssistant';

export default function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pinned, setPinned] = useState(false);

  return (
    <div className={`app-shell ${pinned ? 'pinned' : ''}`}>
      <Sidebar
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        pinned={pinned}
        onTogglePin={setPinned}
      />
      <div className="app-main">
        <div className="mobile-topbar">
          <button
            type="button"
            className="topbar-menu-btn"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={20} />
          </button>
          <strong>Dharti Agri Rentals</strong>
        </div>

        <main className="app-content">
          <Outlet />
        </main>
      </div>
      <DhartiAiAssistant />
    </div>
  );
}
