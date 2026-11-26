import { useState } from 'react';
import { useSelector } from 'react-redux';
import { AlertTriangle, Bot, Clock, Inbox, Smile, Timer, UserX, CheckCircle2 } from 'lucide-react';
import { useGetOverviewQuery } from '../services/analyticsApi';
import { selectOnlineStaff } from '../features/presence/presenceSlice';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { StatCard } from '../components/ui/StatCard';
import { ErrorState, Skeleton } from '../components/ui/Feedback';
import { TrendChart } from '../components/analytics/TrendChart';
import { BarList } from '../components/analytics/BarList';
import { SentimentBar } from '../components/analytics/SentimentBar';
import { AgentPerformanceTable } from '../components/analytics/AgentPerformanceTable';
import { CATEGORIES, PRIORITIES, STATUSES } from '../utils/constants';
import { formatHours } from '../utils/format';

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

const toRows = (options, map) => options.map((o) => ({ key: o.value, label: o.label, value: map?.[o.value] ?? 0 }));
const pct = (v) => (v == null ? '-' : `${v}%`);

function RangePicker({ value, onChange }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5" role="group" aria-label="Date range">
      {RANGES.map((r) => (
        <button
          key={r.days}
          type="button"
          onClick={() => onChange(r.days)}
          aria-pressed={value === r.days}
          className={`rounded-md px-3 py-1.5 text-sm font-medium ${value === r.days ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton className="h-80 w-full" />
    </div>
  );
}

/** Admin dashboard - refreshes itself in real time via the `analytics:invalidate` socket event. */
export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data, isLoading, isFetching, error, refetch } = useGetOverviewQuery(days);
  const onlineStaff = useSelector(selectOnlineStaff);

  const k = data?.kpis;

  return (
    <>
      <PageHeader
        title="Support analytics"
        description={`Live overview · ${onlineStaff.length} staff online${isFetching && !isLoading ? ' · updating...' : ''}`}
        actions={<RangePicker value={days} onChange={setDays} />}
      />

      {isLoading ? (
        <AnalyticsSkeleton />
      ) : error ? (
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Active tickets" value={k.activeTickets} hint={`${k.totalTickets} total`} icon={Inbox} tone="blue" to="/tickets?status=open" />
            <StatCard label="Unassigned" value={k.unassignedTickets} hint="Waiting in queue" icon={UserX} tone="amber" to="/tickets?assignedTo=unassigned" />
            <StatCard label="Overdue (SLA)" value={k.overdueTickets} hint="Past resolution target" icon={AlertTriangle} tone="red" to="/tickets?overdue=true" />
            <StatCard label="Resolved" value={k.resolvedInRange} hint={`${k.createdInRange} created in ${days}d`} icon={CheckCircle2} tone="green" />
            <StatCard label="Avg first response" value={formatHours(k.avgFirstResponseHours)} hint={`SLA met: ${pct(k.firstResponseSlaRate)}`} icon={Clock} />
            <StatCard label="Avg resolution time" value={formatHours(k.avgResolutionHours)} hint={`SLA met: ${pct(k.resolutionSlaRate)}`} icon={Timer} />
            <StatCard label="Customer satisfaction" value={k.csat ? `${k.csat.toFixed(1)} / 5` : '-'} hint={`${k.ratingsCount} ratings`} icon={Smile} tone="violet" />
            <StatCard label="AI-assisted replies" value={k.aiAssistedReplies} hint={`AI triage: ${data.aiProviders.claude} Claude · ${data.aiProviders.heuristic} heuristic`} icon={Bot} tone="violet" />
          </div>

          <Card>
            <CardHeader title="Ticket volume" subtitle={`Created vs resolved per day, last ${days} days`} />
            <CardBody>
              <TrendChart data={data.trend} />
            </CardBody>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader title="By status" subtitle="All tickets" />
              <CardBody>
                <BarList data={toRows(STATUSES, data.byStatus)} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Active by priority" subtitle="Open work, low to urgent" />
              <CardBody>
                <BarList data={toRows(PRIORITIES, data.byPriority)} emptyLabel="No active tickets" />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Customer sentiment" subtitle={`AI analysis, last ${days} days`} />
              <CardBody>
                <SentimentBar data={data.bySentiment} />
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader title="Top categories" subtitle={`Last ${days} days`} />
              <CardBody>
                <BarList data={toRows(CATEGORIES, data.byCategory)} ranked />
              </CardBody>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader title="Agent performance" subtitle={`Resolved in the last ${days} days · current workload`} />
              <CardBody>
                <AgentPerformanceTable agents={data.agentPerformance} />
              </CardBody>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
