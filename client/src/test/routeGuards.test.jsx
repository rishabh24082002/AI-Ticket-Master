import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import { ProtectedRoute } from '../components/layout/RouteGuards';
import { authState, renderWithProviders } from './utils';

const routes = (
  <>
    <Route path="/login" element={<p>Login page</p>} />
    <Route path="/" element={<p>Home</p>} />
  </>
);

function renderGuard({ role, roles, status }) {
  const preloadedState = status ? { auth: { user: null, accessToken: null, status } } : authState(role);
  return renderWithProviders(<ProtectedRoute roles={roles} />, {
    route: '/secret',
    path: '/secret',
    preloadedState,
    extraRoutes: routes,
  });
}

describe('ProtectedRoute', () => {
  it('shows a loader while the session is being restored', () => {
    renderGuard({ status: 'checking' });
    expect(screen.getByRole('status')).toHaveTextContent(/restoring your session/i);
  });

  it('redirects anonymous users to /login', () => {
    renderGuard({});
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('redirects users whose role is not allowed back to the dashboard', () => {
    renderGuard({ role: 'customer', roles: ['admin'] });
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('renders the protected content for an allowed role', () => {
    renderWithProviders(<ProtectedRoute roles={['admin']} />, {
      route: '/secret',
      path: '/secret',
      preloadedState: authState('admin'),
      extraRoutes: routes,
    });
    expect(screen.queryByText('Login page')).not.toBeInTheDocument();
    expect(screen.queryByText('Home')).not.toBeInTheDocument();
  });
});
