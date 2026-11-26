import clsx from 'clsx';
import { AlertTriangle, ArrowDown, ArrowUp, ChevronsUp, Minus } from 'lucide-react';
import { LABELS } from '../../utils/constants';

const TONES = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
};

export function Badge({ tone = 'gray', icon: Icon, className, children }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap', TONES[tone], className)}>
      {Icon && <Icon className="h-3 w-3" aria-hidden />}
      {children}
    </span>
  );
}

const STATUS_TONE = { open: 'blue', in_progress: 'violet', waiting_on_customer: 'amber', resolved: 'green', closed: 'gray' };
export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status]}>{LABELS.status[status] ?? status}</Badge>;

// Priority always pairs color with an icon + text, so it never relies on color alone.
const PRIORITY = {
  low: { tone: 'gray', icon: ArrowDown },
  medium: { tone: 'blue', icon: Minus },
  high: { tone: 'orange', icon: ArrowUp },
  urgent: { tone: 'red', icon: ChevronsUp },
};
export const PriorityBadge = ({ priority }) => (
  <Badge tone={PRIORITY[priority]?.tone} icon={PRIORITY[priority]?.icon}>
    {LABELS.priority[priority] ?? priority}
  </Badge>
);

const SENTIMENT_TONE = { positive: 'green', neutral: 'gray', negative: 'orange', frustrated: 'red' };
const SENTIMENT_EMOJI = { positive: '🙂', neutral: '😐', negative: '🙁', frustrated: '😠' };
export const SentimentBadge = ({ sentiment }) =>
  sentiment ? (
    <Badge tone={SENTIMENT_TONE[sentiment]}>
      <span aria-hidden>{SENTIMENT_EMOJI[sentiment]}</span> {LABELS.sentiment[sentiment]}
    </Badge>
  ) : null;

export const OverdueBadge = () => (
  <Badge tone="red" icon={AlertTriangle}>
    Overdue
  </Badge>
);

export const CategoryBadge = ({ category }) => <Badge tone="gray">{LABELS.category[category] ?? category}</Badge>;
