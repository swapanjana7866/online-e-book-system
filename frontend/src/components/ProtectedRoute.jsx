import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import LoadingSpinner from './LoadingSpinner.jsx';

export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingSpinner full label="Opening your library…" />;
  if (!user) return <Navigate to={/^\/admin(?:\/|$)/.test(location.pathname) ? '/librarian/login' : '/login'} replace state={{ from: location }} />;
  return <Outlet />;
}
