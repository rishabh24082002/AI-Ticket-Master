import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoginPage from '../pages/LoginPage';
import { authState, renderWithProviders } from './utils';

describe('LoginPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows client-side validation errors without calling the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<LoginPage />, { preloadedState: authState(null) });

    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fills credentials from the demo account buttons', async () => {
    renderWithProviders(<LoginPage />, { preloadedState: authState(null) });
    await userEvent.click(screen.getByRole('button', { name: 'Agent' }));
    expect(screen.getByLabelText('Email')).toHaveValue('priya@supportiq.dev');
    expect(screen.getByLabelText('Password')).toHaveValue('Agent@123');
  });

  it('stores the session in Redux on successful login', async () => {
    const user = { _id: 'u1', name: 'Ava Admin', email: 'admin@supportiq.dev', role: 'admin' };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { user, accessToken: 'abc' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const { store } = renderWithProviders(<LoginPage />, { preloadedState: authState(null) });

    await userEvent.type(screen.getByLabelText('Email'), 'admin@supportiq.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'Admin@123');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(store.getState().auth.status).toBe('authenticated'));
    expect(store.getState().auth.accessToken).toBe('abc');
    expect(localStorage.length).toBe(0); // the token is never persisted to storage
  });

  it('shows the server error message on failed login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: false, message: 'Invalid email or password' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    renderWithProviders(<LoginPage />, { preloadedState: authState(null) });
    await userEvent.type(screen.getByLabelText('Email'), 'x@y.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});
