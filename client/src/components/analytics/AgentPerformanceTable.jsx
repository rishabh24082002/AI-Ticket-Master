import { useSelector } from 'react-redux';
import { Star } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { selectOnlineStaff } from '../../features/presence/presenceSlice';
import { formatHours } from '../../utils/format';

export function AgentPerformanceTable({ agents }) {
  const online = useSelector(selectOnlineStaff);
  const maxResolved = Math.max(1, ...agents.map((a) => a.resolved));

  if (!agents.length) return <p className="py-6 text-center text-sm text-slate-500">No agents yet</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          <tr className="border-b border-slate-100">
            <th scope="col" className="py-2 pr-3 text-left">
              Agent
            </th>
            <th scope="col" className="px-3 py-2 text-left">
              Resolved
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Active
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Overdue
            </th>
            <th scope="col" className="px-3 py-2 text-right">
              Avg resolution
            </th>
            <th scope="col" className="py-2 pl-3 text-right">
              Rating
            </th>
          </tr>
        </thead>
        <tbody className="tabular divide-y divide-slate-100">
          {agents.map((a) => (
            <tr key={a.id}>
              <td className="py-2.5 pr-3">
                <div className="flex items-center gap-2">
                  <Avatar name={a.name} size="sm" online={online.includes(a.id)} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{a.name}</p>
                    <p className="truncate text-xs text-slate-500">{a.email}</p>
                  </div>
                </div>
              </td>
              <td className="min-w-36 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-r bg-slate-100">
                    <div
                      className="h-1.5 rounded-r bg-series-1"
                      style={{ width: `${(a.resolved / maxResolved) * 100}%` }}
                    />
                  </div>
                  <span className="w-6 text-right font-medium">{a.resolved}</span>
                </div>
              </td>
              <td className="px-3 py-2.5 text-right">{a.activeTickets}</td>
              <td className={`px-3 py-2.5 text-right ${a.overdue ? 'font-medium text-red-600' : ''}`}>
                {a.overdue}
              </td>
              <td className="px-3 py-2.5 text-right">{formatHours(a.avgResolutionHours)}</td>
              <td className="py-2.5 pl-3 text-right">
                {a.avgRating ? (
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />{' '}
                    {a.avgRating.toFixed(1)}
                  </span>
                ) : (
                  '-'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
