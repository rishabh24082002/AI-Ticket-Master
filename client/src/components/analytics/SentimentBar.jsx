import { LABELS } from '../../utils/constants';

// Ordered scale -> diverging encoding: blue (positive) <-> neutral gray <-> red (negative side).
const ORDER = [
  { key: 'positive', color: '#257de0' },
  { key: 'neutral', color: '#c2c2c2' },
  { key: 'negative', color: '#f08a8a' },
  { key: 'frustrated', color: '#dc3c3d' },
];

/**
 * Thin segmented bar + figure rows. The rows carry name, count and share, and each has a
 * swatch, so the bar itself never needs text and color is never the only cue.
 */
export function SentimentBar({ data }) {
  const total = ORDER.reduce((n, o) => n + (data[o.key] ?? 0), 0);
  if (!total) return <p className="py-6 text-center text-sm text-slate-500">No analyzed tickets in this period</p>;

  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded" role="img" aria-label="Sentiment distribution">
        {ORDER.map(({ key, color }) =>
          data[key] ? <div key={key} style={{ flexGrow: data[key], background: color }} title={`${LABELS.sentiment[key]}: ${data[key]}`} /> : null,
        )}
      </div>
      <ul className="mt-4 space-y-2">
        {ORDER.map(({ key, color }) => (
          <li key={key} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-slate-700">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} aria-hidden />
              {LABELS.sentiment[key]}
            </span>
            <span className="tabular font-medium text-slate-900">
              {data[key] ?? 0}
              <span className="ml-1.5 text-xs font-normal text-ink-secondary">{Math.round(((data[key] ?? 0) / total) * 100)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
