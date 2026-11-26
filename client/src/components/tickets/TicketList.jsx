import { Link, useNavigate } from 'react-router';
import { MessageSquare, Sparkles } from 'lucide-react';
import { CategoryBadge, OverdueBadge, PriorityBadge, SentimentBadge, StatusBadge } from '../ui/Badge';
import { Avatar } from '../ui/Avatar';
import { Skeleton } from '../ui/Feedback';
import { timeAgo } from '../../utils/format';

function Assignee({ user }) {
  if (!user) return <span className="text-xs text-slate-400 italic">Unassigned</span>;
  return (
    <span className="flex items-center gap-2">
      <Avatar name={user.name} size="sm" />
      <span className="truncate text-sm text-slate-700">{user.name}</span>
    </span>
  );
}

export function TicketListSkeleton({ rows = 6 }) {
  return (
    <div className="divide-y divide-slate-100" aria-busy="true" aria-label="Loading tickets">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="hidden h-4 w-24 md:block" />
          <Skeleton className="hidden h-4 w-24 md:block" />
        </div>
      ))}
    </div>
  );
}

export function TicketList({ tickets, showCustomer, showAI }) {
  const navigate = useNavigate();

  return (
    <>
      <ul className="divide-y divide-slate-100 md:hidden">
        {tickets.map((t) => (
          <li key={t._id}>
            <Link to={`/tickets/${t._id}`} className="block space-y-2 px-4 py-4 hover:bg-slate-50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{t.ticketNumber}</span>
                <span className="text-xs text-slate-400">{timeAgo(t.createdAt)}</span>
              </div>
              <p className="font-medium text-slate-900">{t.subject}</p>
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge status={t.status} />
                <PriorityBadge priority={t.priority} />
                {t.isOverdue && <OverdueBadge />}
                {showAI && <SentimentBadge sentiment={t.ai?.sentiment} />}
              </div>
              {showCustomer && <p className="text-xs text-slate-500">From {t.customer?.name}</p>}
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium tracking-wide text-slate-500 uppercase">
            <tr>
              <th scope="col" className="px-4 py-3">
                Ticket
              </th>
              <th scope="col" className="px-4 py-3">
                Status
              </th>
              <th scope="col" className="px-4 py-3">
                Priority
              </th>
              {showCustomer && (
                <th scope="col" className="px-4 py-3">
                  Customer
                </th>
              )}
              <th scope="col" className="px-4 py-3">
                Assignee
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Updated
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tickets.map((t) => (
              <tr
                key={t._id}
                className="cursor-pointer hover:bg-slate-50"
                onClick={() => navigate(`/tickets/${t._id}`)}
              >
                <td className="max-w-md px-4 py-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium">{t.ticketNumber}</span>
                    <CategoryBadge category={t.category} />
                    {t.isOverdue && <OverdueBadge />}
                  </div>
                  <Link
                    to={`/tickets/${t._id}`}
                    className="mt-1 block truncate font-medium text-slate-900 hover:text-brand-700"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {t.subject}
                  </Link>
                  {showAI && t.ai?.summary ? (
                    <p
                      className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500"
                      title={t.ai.summary}
                    >
                      <Sparkles className="h-3 w-3 shrink-0 text-violet-500" aria-label="AI summary" />
                      {t.ai.summary}
                    </p>
                  ) : (
                    <p className="mt-0.5 truncate text-xs text-slate-500">{t.description}</p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge status={t.status} />
                    {showAI && <SentimentBadge sentiment={t.ai?.sentiment} />}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <PriorityBadge priority={t.priority} />
                </td>
                {showCustomer && (
                  <td className="px-4 py-3">
                    <p className="truncate text-slate-700">{t.customer?.name}</p>
                    <p className="truncate text-xs text-slate-500">{t.customer?.email}</p>
                  </td>
                )}
                <td className="px-4 py-3">
                  <Assignee user={t.assignedTo} />
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap text-slate-500">
                  <div>{timeAgo(t.lastActivityAt ?? t.updatedAt)}</div>
                  <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-400">
                    <MessageSquare className="h-3 w-3" aria-hidden /> {t.messageCount ?? 0}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
