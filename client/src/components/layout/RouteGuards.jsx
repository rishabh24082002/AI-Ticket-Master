import { Navigate, Outlet, useLocation } from 'react-router';
import { useSelector } from 'react-redux';
import { selectAuthStatus, selectRole } from '../../features/auth/authSlice';
import { PageLoader } from '../ui/Spinner';

export function ProtectedRoute({ roles }) {
  const status = useSelector(selectAuthStatus);
  const role = useSelector(selectRole);
  const location = useLocation();

  if (status === 'checking') return <PageLoader label="Restoring your session..." />;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(role)) return <Navigate to="/" replace />;
  return <Outlet />;
}

export function GuestRoute() {
  const status = useSelector(selectAuthStatus);
  const location = useLocation();
  if (status === 'checking') return <PageLoader label="Loading..." />;
  if (status === 'authenticated') return <Navigate to={location.state?.from?.pathname ?? '/'} replace />;
  return <Outlet />;
}
