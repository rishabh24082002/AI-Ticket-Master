import { useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Table2, LineChart as LineIcon } from 'lucide-react';
import { formatDate } from '../../utils/format';

// Categorical slots 1 & 2 of the validated reference palette (passes CVD + normal-vision gates).
// Slot 2 is < 3:1 on white, so the chart always ships a visible legend and a table view (relief rule).
const SERIES = [
  { key: 'created', label: 'Created', color: '#257de0' },
  { key: 'resolved', label: 'Resolved', color: '#f47230' },
];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-slate-900">{formatDate(label)}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-700">
          <span className="h-0.5 w-3 rounded" style={{ background: p.color }} aria-hidden />
          {p.name}: <span className="tabular font-medium text-slate-900">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

/** Created vs resolved per day: one shared y-axis (same unit), crosshair tooltip, legend + table toggle. */
export function TrendChart({ data }) {
  const [asTable, setAsTable] = useState(false);
  const tickEvery = Math.max(1, Math.ceil(data.length / 8));

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          aria-pressed={asTable}
        >
          {asTable ? <LineIcon className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />}
          {asTable ? 'View chart' : 'View as table'}
        </button>
      </div>

      {asTable ? (
        <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-100">
          <table className="w-full text-sm">
            <caption className="sr-only">Tickets created and resolved per day</caption>
            <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">Date</th>
                {SERIES.map((s) => (
                  <th key={s.key} scope="col" className="px-3 py-2 text-right font-medium">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular divide-y divide-slate-100">
              {data.map((d) => (
                <tr key={d.date}>
                  <td className="px-3 py-1.5 text-slate-700">{formatDate(d.date)}</td>
                  <td className="px-3 py-1.5 text-right">{d.created}</td>
                  <td className="px-3 py-1.5 text-right">{d.resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-72" role="img" aria-label="Line chart of tickets created and resolved per day">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="#e7e7e7" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatDate}
                interval={tickEvery - 1}
                tick={{ fontSize: 12, fill: '#666666' }}
                axisLine={{ stroke: '#c2c2c2' }}
                tickLine={false}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#666666' }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#c2c2c2', strokeDasharray: '3 3' }} />
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: '#666666' }} />
              {SERIES.map((s) => (
                <Line
                  key={s.key}
                  type="linear"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
