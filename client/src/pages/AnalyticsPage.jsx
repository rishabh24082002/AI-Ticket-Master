import { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Inbox,
  Smile,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useGetOverviewQuery } from '../services/analyticsApi';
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

const toRows = (options, map) =>
  options.map((o) => ({ key: o.value, label: o.label, value: map?.[o.value] ?? 0 }));
const pct = (v) => (v == null ? '-' : `${v}%`);

function RangePicker({ value, onChange }) {
  return (
    <div
      className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
      role="group"
      aria-label="Date range"
    >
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

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data, isLoading, isFetching, error, refetch } = useGetOverviewQuery(days);

  const k = data?.kpis;

  return (
    <>
      <PageHeader
        title="Reports & analytics"
        description={`Support performance over the last ${days} days${isFetching && !isLoading ? ' · updating...' : ''}`}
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
            <StatCard
              label={`Created (${days}d)`}
              value={k.createdInRange}
              hint={`${k.totalTickets} tickets all-time`}
              icon={Inbox}
              tone="blue"
            />
            <StatCard
              label={`Resolved (${days}d)`}
              value={k.resolvedInRange}
              hint="Tickets closed out in this period"
              icon={CheckCircle2}
              tone="green"
            />
            <StatCard
              label="Net backlog change"
              value={`${k.createdInRange - k.resolvedInRange > 0 ? '+' : ''}${k.createdInRange - k.resolvedInRange}`}
              hint={
                k.createdInRange > k.resolvedInRange
                  ? 'Backlog growing: more created than resolved'
                  : 'Backlog shrinking or steady'
              }
              icon={k.createdInRange > k.resolvedInRange ? TrendingUp : TrendingDown}
              tone={k.createdInRange > k.resolvedInRange ? 'amber' : 'green'}
            />
            <StatCard
              label="Resolution SLA met"
              value={pct(k.resolutionSlaRate)}
              hint={`First response SLA met: ${pct(k.firstResponseSlaRate)}`}
              icon={Target}
              tone="violet"
            />
            <StatCard
              label="Avg first response"
              value={formatHours(k.avgFirstResponseHours)}
              hint="Time until the first staff reply"
              icon={Clock}
            />
            <StatCard
              label="Avg resolution time"
              value={formatHours(k.avgResolutionHours)}
              hint="Created to resolved"
              icon={Timer}
            />
            <StatCard
              label="Customer satisfaction"
              value={k.csat ? `${k.csat.toFixed(1)} / 5` : '-'}
              hint={`${k.ratingsCount} ratings`}
              icon={Smile}
              tone="violet"
            />
            <StatCard
              label="AI-assisted replies"
              value={k.aiAssistedReplies}
              hint={`AI triage: ${data.aiProviders.claude} Claude · ${data.aiProviders.heuristic} heuristic`}
              icon={Bot}
              tone="violet"
            />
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
              <CardHeader
                title="Agent performance"
                subtitle={`Resolved in the last ${days} days · current workload`}
              />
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
