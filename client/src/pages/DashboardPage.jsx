import { Link } from 'react-router';
import { useSelector } from 'react-redux';
import { AlertTriangle, CheckCircle2, Clock, Inbox, MessageCircleQuestion, Plus, UserCheck, UserX } from 'lucide-react';
import { useGetTicketStatsQuery, useGetTicketsQuery } from '../services/ticketsApi';
import { selectUser } from '../features/auth/authSlice';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardHeader } from '../components/ui/Card';
import { StatCard } from '../components/ui/StatCard';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState } from '../components/ui/Feedback';
import { TicketList, TicketListSkeleton } from '../components/tickets/TicketList';
import { ROLES } from '../utils/constants';
import AdminDashboard from './AdminDashboard';

function TicketPanel({ title, subtitle, query, link, emptyTitle, showAI }) {
  const { data, isLoading, error, refetch } = useGetTicketsQuery(query);
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          <Link to={link} className="text-sm font-medium text-brand-700 hover:underline">
            View all
          </Link>
        }
      />
      {isLoading ? (
        <TicketListSkeleton rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length ? (
        <TicketList tickets={data.items} showCustomer={showAI} showAI={showAI} />
      ) : (
        <EmptyState title={emptyTitle} />
      )}
    </Card>
  );
}

function CustomerDashboard({ user }) {
  const { data: s } = useGetTicketStatsQuery();
  return (
    <>
      <PageHeader
        title={`Hi ${user.name.split(' ')[0]} 👋`}
        description="Here's what's happening with your support requests."
        actions={
          <Link to="/tickets/new">
            <Button icon={Plus}>New ticket</Button>
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Open requests" value={s?.active} icon={Inbox} tone="blue" to="/tickets?status=open" />
        <StatCard label="Awaiting your reply" value={s?.byStatus?.waiting_on_customer ?? 0} icon={MessageCircleQuestion} tone="amber" to="/tickets?status=waiting_on_customer" />
        <StatCard label="Resolved" value={s?.byStatus?.resolved ?? 0} icon={CheckCircle2} tone="green" to="/tickets?status=resolved" />
        <StatCard label="All tickets" value={s?.total} icon={Clock} to="/tickets" />
      </div>
      <TicketPanel title="Recent tickets" query={{ limit: 5, sortBy: 'lastActivityAt' }} link="/tickets" emptyTitle="You haven't opened any tickets yet" />
    </>
  );
}

function AgentDashboard({ user }) {
  const { data: s } = useGetTicketStatsQuery();
  return (
    <>
      <PageHeader title={`Welcome back, ${user.name.split(' ')[0]}`} description="Your workload and the shared queue, updated in real time." />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Assigned to me" value={s?.assignedToMe} hint="Active tickets" icon={UserCheck} tone="blue" to="/tickets?assignedTo=me" />
        <StatCard label="Unassigned queue" value={s?.unassigned} hint="Ready to claim" icon={UserX} tone="amber" to="/tickets?assignedTo=unassigned" />
        <StatCard label="Overdue" value={s?.overdue} hint="Past SLA target" icon={AlertTriangle} tone="red" to="/tickets?overdue=true" />
        <StatCard label="Urgent & high" value={(s?.byPriority?.urgent ?? 0) + (s?.byPriority?.high ?? 0)} hint="Active" icon={Clock} tone="violet" to="/tickets?priority=urgent" />
      </div>
      <div className="space-y-6">
        <TicketPanel
          title="My active tickets"
          subtitle="Sorted by priority"
          query={{ assignedTo: 'me', status: 'open,in_progress,waiting_on_customer', sortBy: 'priority', limit: 5 }}
          link="/tickets?assignedTo=me&sortBy=priority"
          emptyTitle="Nothing assigned to you - claim a ticket from the queue"
          showAI
        />
        <TicketPanel
          title="Unassigned queue"
          subtitle="Oldest SLA deadline first"
          query={{ assignedTo: 'unassigned', status: 'open,in_progress,waiting_on_customer', sortBy: 'slaDue', order: 'asc', limit: 5 }}
          link="/tickets?assignedTo=unassigned&sortBy=slaDue&order=asc"
          emptyTitle="The queue is empty 🎉"
          showAI
        />
      </div>
    </>
  );
}

export default function DashboardPage() {
  const user = useSelector(selectUser);
  if (user.role === ROLES.ADMIN) return <AdminDashboard />;
  if (user.role === ROLES.AGENT) return <AgentDashboard user={user} />;
  return <CustomerDashboard user={user} />;
}
