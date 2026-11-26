import clsx from 'clsx';
import { initials } from '../../utils/format';

const COLORS = [
  'bg-blue-600',
  'bg-emerald-600',
  'bg-violet-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-cyan-700',
];
const colorFor = (name = '') => COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];

export function Avatar({ name, size = 'md', online }) {
  const sz =
    size === 'sm' ? 'h-7 w-7 text-[11px]' : size === 'lg' ? 'h-11 w-11 text-base' : 'h-9 w-9 text-xs';
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={clsx(
          'inline-flex items-center justify-center rounded-full font-semibold text-white',
          sz,
          colorFor(name),
        )}
        aria-hidden
      >
        {initials(name) || '?'}
      </span>
      {online !== undefined && (
        <span
          className={clsx(
            'absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full ring-2 ring-white',
            online ? 'bg-emerald-500' : 'bg-slate-300',
          )}
          title={online ? 'Online' : 'Offline'}
        />
      )}
    </span>
  );
}
