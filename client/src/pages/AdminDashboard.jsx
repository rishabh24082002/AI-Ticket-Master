import { Link } from 'react-router';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { AlertTriangle, ArrowRight, Flame, Inbox, Shuffle, Sparkles, UserX, Users } from 'lucide-react';
import { useAssignTicketMutation, useGetTicketStatsQuery, useGetTicketsQuery } from '../services/ticketsApi';
import { useGetAgentsQuery } from '../services/usersApi';
import { selectUser } from '../features/auth/authSlice';
import { selectOnlineStaff } from '../features/presence/presenceSlice';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardHeader } from '../components/ui/Card';
import { StatCard } from '../components/ui/StatCard';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { PriorityBadge, SentimentBadge } from '../components/ui/Badge';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/Feedback';
import { errorMessage, timeAgo } from '../utils/format';
import { ACTIVE_PARAM as ACTIVE } from '../utils/constants';

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

function ListSkeleton() {
  return (
    <div className="space-y-3 p-5">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

function AttentionList({
  title,
  subtitle,
  icon: Icon,
  iconClass,
  query,
  viewAllTo,
  emptyTitle,
  renderMeta,
  action,
}) {
  const { data, isLoading, error, refetch } = useGetTicketsQuery(query);

  return (
    <Card className="flex flex-col overflow-hidden">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Icon className={`h-4 w-4 ${iconClass}`} aria-hidden /> {title}
            {data && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular">
                {data.pagination.total}
              </span>
            )}
          </span>
        }
        subtitle={subtitle}
        action={
          <Link
            to={viewAllTo}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
          >
            View all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />
      {isLoading ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState title={emptyTitle} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.items.map((t) => (
            <li key={t._id} className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <Link
                  to={`/tickets/${t._id}`}
                  className="block truncate text-sm font-medium text-slate-900 hover:text-brand-700"
                >
                  <span className="mr-2 text-xs font-normal text-slate-500">{t.ticketNumber}</span>
                  {t.subject}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <PriorityBadge priority={t.priority} />
                  {renderMeta(t)}
                </div>
              </div>
              {action?.(t)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AutoAssignButton({ ticket }) {
  const [assign, { isLoading }] = useAssignTicketMutation();
  const run = async () => {
    try {
      const updated = await assign({ id: ticket._id, auto: true }).unwrap();
      toast.success(`${ticket.ticketNumber} → ${updated.assignedTo?.name}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={Shuffle}
      loading={isLoading}
      onClick={run}
      title="Assign to the least busy agent"
    >
      <span className="hidden sm:inline">Auto-assign</span>
    </Button>
  );
}

function TeamCard() {
  const { data: agents = [], isLoading } = useGetAgentsQuery();
  const online = useSelector(selectOnlineStaff);
  const team = agents.filter((a) => a.role === 'agent');
  const max = Math.max(1, ...team.map((a) => a.activeTickets));
  const onlineCount = team.filter((a) => online.includes(a._id)).length;

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Users className="h-4 w-4 text-brand-600" aria-hidden /> Team right now
          </span>
        }
        subtitle={`${onlineCount} of ${team.length} agents online`}
        action={
          <Link to="/users" className="text-sm font-medium text-brand-700 hover:underline">
            Manage
          </Link>
        }
      />
      {isLoading ? (
        <ListSkeleton />
      ) : team.length === 0 ? (
        <EmptyState title="No agents yet" description="Add agents from the Users page." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {team.map((a) => (
            <li key={a._id} className="flex items-center gap-3 px-5 py-3">
              <Avatar name={a.name} size="sm" online={online.includes(a._id)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{a.name}</p>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-r bg-slate-100" aria-hidden>
                    <div
                      className="h-1.5 rounded-r bg-series-1"
                      style={{ width: `${(a.activeTickets / max) * 100}%` }}
                    />
                  </div>
                  <span className="w-16 text-right text-xs text-slate-500 tabular">
                    {a.activeTickets} active
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function AdminDashboard() {
  const user = useSelector(selectUser);
  const { data: s } = useGetTicketStatsQuery();
  const { data: today } = useGetTicketsQuery({ from: startOfToday(), limit: 1 });

  return (
    <>
      <PageHeader
        title={`Good to see you, ${user.name.split(' ')[0]}`}
        description="Live operations - what needs attention right now. Updates in real time."
        actions={
          <Link to="/analytics">
            <Button variant="secondary" icon={ArrowRight}>
              Reports & analytics
            </Button>
          </Link>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          label="Active tickets"
          value={s?.active}
          hint={`${s?.byStatus?.waiting_on_customer ?? 0} waiting on customer`}
          icon={Inbox}
          tone="blue"
          to={`/tickets?status=${ACTIVE}`}
        />
        <StatCard
          label="Unassigned"
          value={s?.unassigned}
          hint="Need an owner"
          icon={UserX}
          tone="amber"
          to={`/tickets?assignedTo=unassigned&status=${ACTIVE}`}
        />
        <StatCard
          label="Overdue (SLA)"
          value={s?.overdue}
          hint="Past resolution target"
          icon={AlertTriangle}
          tone="red"
          to="/tickets?overdue=true&sortBy=slaDue&order=asc"
        />
        <StatCard
          label="Urgent open"
          value={s?.byPriority?.urgent ?? 0}
          hint={`${s?.byPriority?.high ?? 0} high priority`}
          icon={Flame}
          tone="red"
          to={`/tickets?priority=urgent&status=${ACTIVE}`}
        />
        <StatCard
          label="New today"
          value={today?.pagination.total}
          hint="Created since midnight"
          icon={Sparkles}
          tone="violet"
          to={`/tickets?from=${encodeURIComponent(startOfToday())}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <AttentionList
            title="Unassigned queue"
            subtitle="Oldest SLA deadline first - assign them before they breach"
            icon={UserX}
            iconClass="text-amber-600"
            query={{ assignedTo: 'unassigned', status: ACTIVE, sortBy: 'slaDue', order: 'asc', limit: 5 }}
            viewAllTo={`/tickets?assignedTo=unassigned&status=${ACTIVE}&sortBy=slaDue&order=asc`}
            emptyTitle="Every ticket has an owner 🎉"
            renderMeta={(t) => (
              <span>
                {t.isOverdue ? (
                  <span className="font-medium text-red-600">SLA breached</span>
                ) : (
                  `due ${timeAgo(t.sla?.resolutionDue)}`
                )}
              </span>
            )}
            action={(t) => <AutoAssignButton ticket={t} />}
          />
          <AttentionList
            title="Overdue tickets"
            subtitle="Past their resolution target"
            icon={AlertTriangle}
            iconClass="text-red-600"
            query={{ overdue: 'true', sortBy: 'slaDue', order: 'asc', limit: 5 }}
            viewAllTo="/tickets?overdue=true&sortBy=slaDue&order=asc"
            emptyTitle="No SLA breaches - nice work"
            renderMeta={(t) => (
              <span>
                {t.assignedTo ? t.assignedTo.name : <span className="text-amber-700">unassigned</span>} · due{' '}
                {timeAgo(t.sla?.resolutionDue)}
              </span>
            )}
          />
        </div>

        <div className="space-y-6">
          <TeamCard />
          <AttentionList
            title="Unhappy customers"
            subtitle="AI flagged negative or frustrated sentiment"
            icon={Sparkles}
            iconClass="text-violet-600"
            query={{ sentiment: 'frustrated,negative', status: ACTIVE, sortBy: 'priority', limit: 4 }}
            viewAllTo={`/tickets?sentiment=frustrated,negative&status=${ACTIVE}&sortBy=priority`}
            emptyTitle="No unhappy customers right now"
            renderMeta={(t) => <SentimentBadge sentiment={t.ai?.sentiment} />}
          />
        </div>
      </div>
    </>
  );
}
