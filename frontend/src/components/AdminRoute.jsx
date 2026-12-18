import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { isLibrarianSession } from '../services/auth.js';

export default function AdminRoute() {
  const { user } = useAuth();
  if (!isLibrarianSession(user)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
