import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router';
import { makeStore } from '../app/store';

export const users = {
  admin: { _id: 'a1', name: 'Ava Admin', email: 'admin@test.dev', role: 'admin' },
  agent: { _id: 'g1', name: 'Priya Sharma', email: 'priya@test.dev', role: 'agent' },
  customer: { _id: 'c1', name: 'John Carter', email: 'john@test.dev', role: 'customer' },
};

export const authState = (role) =>
  role
    ? { auth: { user: users[role], accessToken: 'token', status: 'authenticated' } }
    : { auth: { user: null, accessToken: null, status: 'unauthenticated' } };

/** Renders UI with a real Redux store and an in-memory router. */
export function renderWithProviders(ui, { route = '/', preloadedState, path = '*', extraRoutes = null } = {}) {
  const store = makeStore(preloadedState);
  const result = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
          {extraRoutes}
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  return { store, ...result };
}
