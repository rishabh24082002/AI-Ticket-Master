import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { useSelector } from 'react-redux';
import clsx from 'clsx';
import {
  BarChart3,
  Headset,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Ticket,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { selectUser } from '../../features/auth/authSlice';
import { selectConnected } from '../../features/presence/presenceSlice';
import { useLogoutMutation } from '../../services/authApi';
import { Avatar } from '../ui/Avatar';
import { NotificationBell } from './NotificationBell';
import { ROLES } from '../../utils/constants';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/tickets', label: 'Tickets', icon: Ticket, end: true },
  { to: '/tickets/new', label: 'New ticket', icon: PlusCircle, roles: [ROLES.CUSTOMER] },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, roles: [ROLES.ADMIN] },
  { to: '/users', label: 'Users', icon: Users, roles: [ROLES.ADMIN] },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

function Sidebar({ user, onNavigate }) {
  const items = NAV.filter((n) => !n.roles || n.roles.includes(user.role));
  return (
    <nav className="flex h-full flex-col" aria-label="Main">
      <div className="flex h-16 items-center gap-2 px-5">
        <span className="rounded-lg bg-brand-600 p-1.5 text-white">
          <Headset className="h-5 w-5" aria-hidden />
        </span>
        <span className="text-lg font-semibold tracking-tight">SupportIQ</span>
      </div>
      <ul className="flex-1 space-y-1 px-3 py-2">
        {items.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )
              }
            >
              <Icon className="h-4.5 w-4.5" aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="m-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
        Signed in as <span className="font-medium text-slate-700 capitalize">{user.role}</span>
      </div>
    </nav>
  );
}

export function AppLayout() {
  const user = useSelector(selectUser);
  const connected = useSelector(selectConnected);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logout] = useLogoutMutation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout()
      .unwrap()
      .catch(() => {});
    toast.success('Signed out');
    navigate('/login');
  };

  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
        <Sidebar user={user} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">
            <button
              type="button"
              className="absolute top-4 right-3 rounded-md p-1 text-slate-500 hover:bg-slate-100"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
            <Sidebar user={user} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <span
            className={clsx(
              'hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex',
              connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
            )}
            title={connected ? 'Real-time updates active' : 'Reconnecting to real-time updates'}
          >
            <span className={clsx('h-2 w-2 rounded-full', connected ? 'bg-emerald-500' : 'bg-slate-400')} />
            {connected ? 'Live' : 'Offline'}
          </span>
          <NotificationBell />
          <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
            <Avatar name={user.name} size="sm" />
            <div className="hidden text-sm leading-tight md:block">
              <p className="font-medium text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4.5 w-4.5" />
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
