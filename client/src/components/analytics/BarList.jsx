/**
 * Horizontal bar list (magnitude / part-to-whole). One hue only - the bars encode size,
 * the row label carries identity, and every value is printed so color is never needed.
 * Each row is a hover/focus target with a tooltip showing count and share.
 */
export function BarList({ data, ranked = false, emptyLabel = 'No data in this period' }) {
  const rows = ranked ? [...data].sort((a, b) => b.value - a.value) : data;
  const total = rows.reduce((n, r) => n + r.value, 0);
  const max = Math.max(1, ...rows.map((r) => r.value));

  if (total === 0) return <p className="py-6 text-center text-sm text-slate-500">{emptyLabel}</p>;

  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const share = total ? Math.round((r.value / total) * 100) : 0;
        return (
          <li key={r.key} className="group relative" tabIndex={0} aria-label={`${r.label}: ${r.value} (${share}%)`}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate text-slate-700">{r.label}</span>
              <span className="tabular font-medium text-slate-900">
                {r.value}
                <span className="ml-1.5 text-xs font-normal text-ink-secondary">{share}%</span>
              </span>
            </div>
            {/* 4px rounded data-end, anchored at the baseline (left) */}
            <div className="h-2 w-full rounded-r bg-slate-100">
              <div
                className="h-2 rounded-r bg-series-1 transition-[width] duration-500 group-hover:brightness-90"
                style={{ width: `${Math.max(r.value ? 2 : 0, (r.value / max) * 100)}%` }}
              />
            </div>
            <span
              role="tooltip"
              className="pointer-events-none absolute -top-8 right-0 z-10 hidden rounded-md bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white shadow group-hover:block group-focus:block"
            >
              {r.label}: <span className="tabular">{r.value}</span> tickets · {share}% of total
            </span>
          </li>
        );
      })}
    </ul>
  );
}
