import { useState } from 'react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { Star } from 'lucide-react';
import { useRateTicketMutation } from '../../services/ticketsApi';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Button } from '../ui/Button';
import { errorMessage, formatDateTime, timeAgo } from '../../utils/format';
import { LABELS } from '../../utils/constants';

function SlaRow({ label, due, doneAt }) {
  if (!due) return null;
  const late = doneAt ? new Date(doneAt) > new Date(due) : new Date(due) < new Date();
  const state = doneAt ? (late ? 'Missed' : 'Met') : late ? 'Breached' : `Due ${timeAgo(due)}`;
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd
        className={clsx(
          'font-medium',
          late ? 'text-red-600' : doneAt ? 'text-emerald-700' : 'text-slate-800',
        )}
        title={formatDateTime(due)}
      >
        {late ? '⚠ ' : doneAt ? '✓ ' : ''}
        {state}
      </dd>
    </div>
  );
}

export function SlaCard({ ticket }) {
  return (
    <Card>
      <CardHeader
        title="SLA"
        subtitle={`Targets for ${LABELS.priority[ticket.priority].toLowerCase()} priority`}
      />
      <CardBody>
        <dl className="space-y-2">
          <SlaRow label="First response" due={ticket.sla?.firstResponseDue} doneAt={ticket.firstResponseAt} />
          <SlaRow label="Resolution" due={ticket.sla?.resolutionDue} doneAt={ticket.resolvedAt} />
        </dl>
      </CardBody>
    </Card>
  );
}

const ACTION_TEXT = {
  created: () => 'created the ticket',
  status: (h) => `changed status from ${LABELS.status[h.from] ?? h.from} to ${LABELS.status[h.to] ?? h.to}`,
  priority: (h) =>
    `changed priority from ${LABELS.priority[h.from] ?? h.from} to ${LABELS.priority[h.to] ?? h.to}`,
  category: (h) =>
    `changed category from ${LABELS.category[h.from] ?? h.from} to ${LABELS.category[h.to] ?? h.to}`,
  assigned: (h) => (h.to ? 'assigned the ticket' : 'unassigned the ticket'),
  rated: (h) => `rated the support ${h.to}/5`,
};

export function HistoryCard({ ticket }) {
  const items = [...(ticket.history ?? [])].reverse();
  return (
    <Card>
      <CardHeader title="Activity" />
      <CardBody>
        <ol className="relative space-y-4 border-l border-slate-200 pl-4">
          {items.map((h, i) => (
            <li key={i} className="text-sm">
              <span
                className={clsx(
                  'absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white',
                  h.note === 'AI triage' ? 'bg-violet-500' : 'bg-slate-300',
                )}
              />
              <p className="text-slate-700">
                <span className="font-medium text-slate-900">
                  {h.note === 'AI triage' ? 'AI triage' : (h.by?.name ?? 'System')}
                </span>{' '}
                {(ACTION_TEXT[h.action] ?? (() => h.action))(h)}
                {h.note && h.note !== 'AI triage' && <span className="text-slate-500"> ({h.note})</span>}
              </p>
              <time className="text-xs text-slate-400" dateTime={h.at} title={formatDateTime(h.at)}>
                {timeAgo(h.at)}
              </time>
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}

export function RatingCard({ ticket, canRate }) {
  const [score, setScore] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [rate, { isLoading }] = useRateTicketMutation();

  if (ticket.rating?.score) {
    return (
      <Card>
        <CardBody>
          <p className="text-sm text-slate-500">Customer rating</p>
          <p
            className="mt-1 flex items-center gap-1 text-amber-500"
            aria-label={`${ticket.rating.score} out of 5 stars`}
          >
            {Array.from({ length: 5 }, (_, i) => (
              <Star
                key={i}
                className={clsx('h-5 w-5', i < ticket.rating.score ? 'fill-current' : 'text-slate-300')}
              />
            ))}
          </p>
          {ticket.rating.comment && <p className="mt-2 text-sm text-slate-700">“{ticket.rating.comment}”</p>}
        </CardBody>
      </Card>
    );
  }
  if (!canRate) return null;

  const submit = async () => {
    try {
      await rate({ id: ticket._id, score, comment: comment || undefined }).unwrap();
      toast.success('Thanks for your feedback!');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card>
      <CardHeader title="How did we do?" subtitle="Rate the support you received" />
      <CardBody className="space-y-3">
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={score === n}
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
              onMouseEnter={() => setHover(n)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setScore(n)}
              className="rounded p-0.5 text-amber-500"
            >
              <Star className={clsx('h-7 w-7', n <= (hover || score) ? 'fill-current' : 'text-slate-300')} />
            </button>
          ))}
        </div>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={2}
          maxLength={1000}
          placeholder="Anything to add? (optional)"
          aria-label="Feedback comment"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
        <Button size="sm" disabled={!score} loading={isLoading} onClick={submit}>
          Submit rating
        </Button>
      </CardBody>
    </Card>
  );
}
