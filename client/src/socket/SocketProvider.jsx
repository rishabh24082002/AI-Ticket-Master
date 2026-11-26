import { createContext, useContext, useEffect, useState } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { SOCKET_URL } from '../utils/config';
import { baseApi, refreshSession } from '../services/baseApi';
import { appendMessage } from '../services/ticketsApi';
import { notificationReceived } from '../features/notifications/notificationsSlice';
import { connectionChanged, onlineStaffChanged } from '../features/presence/presenceSlice';

const SocketContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useSocket = () => useContext(SocketContext);

/**
 * Owns the single Socket.IO connection for the logged-in user and bridges server events
 * into Redux / RTK Query:
 *   message:new        -> appended straight into the cached conversation (no refetch)
 *   ticket:* events    -> batched cache-tag invalidation (lists, details, stats refetch)
 *   notification       -> toast + notification centre
 *   presence:update    -> online staff list (admin)
 */
export function SocketProvider({ children }) {
  const store = useStore();
  const dispatch = useDispatch();
  const userId = useSelector((s) => s.auth.user?._id);
  const role = useSelector((s) => s.auth.user?.role);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;

    const s = io(SOCKET_URL, {
      // Callback form => every (re)connect reads the CURRENT access token from the store.
      auth: (cb) => cb({ token: store.getState().auth.accessToken }),
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    // Batch tag invalidations so a burst of events causes one refetch per query.
    let pending = [];
    let timer = null;
    const invalidate = (...tags) => {
      pending.push(...tags);
      clearTimeout(timer);
      timer = setTimeout(() => {
        dispatch(baseApi.util.invalidateTags(pending));
        pending = [];
      }, 250);
    };

    const onTicketEvent = ({ ticket }) =>
      invalidate({ type: 'Ticket', id: 'LIST' }, { type: 'Ticket', id: ticket._id ?? ticket.id }, 'Stats', 'Agents');

    s.on('connect', () => {
      setSocket(s); // expose the socket once it's usable
      dispatch(connectionChanged(true));
      if (role === 'admin') s.emit('presence:get', (res) => res?.ok && dispatch(onlineStaffChanged(res.onlineStaff)));
    });
    s.on('disconnect', () => dispatch(connectionChanged(false)));
    s.on('connect_error', async (err) => {
      dispatch(connectionChanged(false));
      if (/token|auth/i.test(err.message)) {
        // Access token expired while offline: refresh it, then retry the handshake.
        const ok = await refreshSession({
          dispatch,
          getState: store.getState,
          signal: new AbortController().signal,
          endpoint: 'socketRefresh',
          type: 'mutation',
        });
        if (ok) s.connect();
      }
    });

    s.on('ticket:created', onTicketEvent);
    s.on('ticket:updated', onTicketEvent);
    s.on('ticket:deleted', onTicketEvent);
    s.on('analytics:invalidate', () => invalidate('Analytics'));
    s.on('message:new', ({ ticketId, message }) => dispatch(appendMessage(ticketId, message)));
    s.on('presence:update', ({ onlineStaff }) => dispatch(onlineStaffChanged(onlineStaff)));
    s.on('notification', (n) => {
      dispatch(notificationReceived(n));
      const viewingTicket = n.ticketId && window.location.pathname.endsWith(`/tickets/${n.ticketId}`);
      if (!viewingTicket) toast(`${n.title}${n.message ? `\n${n.message}` : ''}`, { icon: '🔔' });
    });

    return () => {
      clearTimeout(timer);
      s.removeAllListeners();
      s.disconnect();
      setSocket(null);
      dispatch(connectionChanged(false));
    };
  }, [userId, role, dispatch, store]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}
