import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Bell } from 'lucide-react';
import clsx from 'clsx';
import {
  allRead,
  cleared,
  selectNotifications,
  selectUnreadCount,
} from '../../features/notifications/notificationsSlice';
import { timeAgo } from '../../utils/format';

export function NotificationBell() {
  const dispatch = useDispatch();
  const items = useSelector(selectNotifications);
  const unread = useSelector(selectUnreadCount);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const toggle = () => {
    setOpen((o) => !o);
    if (!open && unread) dispatch(allRead());
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={toggle}
        className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <span className="text-sm font-semibold">Notifications</span>
            {items.length > 0 && (
              <button
                type="button"
                className="text-xs text-slate-500 hover:text-slate-800"
                onClick={() => dispatch(cleared())}
              >
                Clear all
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-slate-500">You&apos;re all caught up</li>
            )}
            {items.map((n) => (
              <li
                key={n.id}
                className={clsx('border-b border-slate-50 last:border-0', !n.read && 'bg-blue-50/40')}
              >
                <Link
                  to={n.ticketId ? `/tickets/${n.ticketId}` : '#'}
                  onClick={() => setOpen(false)}
                  className="block px-4 py-3 hover:bg-slate-50"
                >
                  <p className="text-sm font-medium text-slate-900">{n.title}</p>
                  {n.message && <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.message}</p>}
                  <p className="mt-1 text-[11px] text-slate-400">{timeAgo(n.at)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
