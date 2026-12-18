import { Outlet } from 'react-router-dom';
import DashboardSidebar from '../components/DashboardSidebar.jsx';

export default function UserDashboardLayout() {
  return <div className="dashboard-page dashboard-library-shell page-container">
    <div className="dashboard-layout">
      <DashboardSidebar />
      <section className="dashboard-content"><Outlet /></section>
    </div>
  </div>;
}