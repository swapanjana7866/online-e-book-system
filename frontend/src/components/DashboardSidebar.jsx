import { NavLink } from 'react-router-dom';
import { FiBook, FiBookOpen, FiGrid, FiPlus, FiSettings, FiUser } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { isLibrarianSession } from '../services/auth.js';

const userLinks = [
  { to: '/dashboard', label: 'Browse Books', icon: FiBookOpen, end: true },
  { to: '/dashboard/profile', label: 'My Profile', icon: FiUser },
  { to: '/dashboard/favourites', label: 'Favourites', icon: FiBook },
  { to: '/dashboard/history', label: 'Reading History', icon: FiBookOpen },
];
const managementLinks = [
  { to: '/admin', label: 'Librarian Home', icon: FiGrid, end: true },
  { to: '/admin/books/new', label: 'Add Book', icon: FiPlus },
  { to: '/admin/books', label: 'Manage Books', icon: FiSettings, end: true },
];

function SidebarLinks({ links }) {
  return links.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `sidebar-link${isActive ? ' sidebar-link-active' : ''}`}>
    <Icon aria-hidden="true" /><span>{label}</span>
  </NavLink>);
}

export default function DashboardSidebar() {
  const { user } = useAuth();
  return <aside className="dashboard-sidebar">
    <nav aria-label="Library navigation"><SidebarLinks links={isLibrarianSession(user) ? userLinks.filter((link) => link.to !== '/dashboard/profile') : userLinks} /></nav>
    {isLibrarianSession(user) && <div className="sidebar-management">
      <h2 id="sidebar-management-title" className="sidebar-label">Librarian management</h2>
      <nav aria-labelledby="sidebar-management-title"><SidebarLinks links={managementLinks} /></nav>
    </div>}
  </aside>;
}
