import clsx from 'clsx';
import { Link } from 'react-router';

/** KPI tile: label, headline value, optional hint. Clickable when `to` is set. */
export function StatCard({ label, value, hint, icon: Icon, tone = 'slate', to }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600',
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    green: 'bg-emerald-50 text-emerald-600',
    violet: 'bg-violet-50 text-violet-600',
  };
  const body = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-semibold text-slate-900">{value ?? '-'}</p>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
      {Icon && (
        <span className={clsx('rounded-lg p-2', tones[tone])}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      )}
    </div>
  );
  const cls = 'block rounded-xl border border-slate-200 bg-white p-4 shadow-sm';
  return to ? (
    <Link to={to} className={clsx(cls, 'transition hover:border-brand-500/50 hover:shadow')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
