import toast from 'react-hot-toast';
import { RefreshCw, Sparkles } from 'lucide-react';
import { useAnalyzeTicketMutation, useUpdateTicketMutation } from '../../services/ticketsApi';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Button } from '../ui/Button';
import { PriorityBadge, SentimentBadge, CategoryBadge } from '../ui/Badge';
import { Spinner } from '../ui/Spinner';
import { errorMessage, timeAgo } from '../../utils/format';

function SentimentMeter({ score }) {
  if (score == null) return null;
  const pct = ((score + 1) / 2) * 100;
  return (
    <div>
      <div
        className="relative h-2 rounded-full bg-gradient-to-r from-red-300 via-slate-200 to-blue-300"
        role="meter"
        aria-valuemin={-1}
        aria-valuemax={1}
        aria-valuenow={score}
        aria-label="Sentiment score"
      >
        <span
          className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-800 ring-2 ring-white"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-500">
        <span>Negative</span>
        <span className="tabular font-medium text-slate-700">
          {score > 0 ? '+' : ''}
          {score.toFixed(2)}
        </span>
        <span>Positive</span>
      </div>
    </div>
  );
}

export function AIInsightsPanel({ ticket, canManage }) {
  const ai = ticket.ai ?? {};
  const [analyze, { isLoading }] = useAnalyzeTicketMutation();
  const [updateTicket, { isLoading: applying }] = useUpdateTicketMutation();

  const refresh = async () => {
    try {
      await analyze(ticket._id).unwrap();
      toast.success('AI analysis refreshed');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const apply = async (field, value) => {
    try {
      await updateTicket({ id: ticket._id, [field]: value }).unwrap();
      toast.success(`${field === 'priority' ? 'Priority' : 'Category'} updated`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const providerLabel =
    ai.provider === 'claude' ? `Claude${ai.model ? ` · ${ai.model}` : ''}` : 'Built-in heuristic engine';

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-600" /> AI insights
          </span>
        }
        subtitle={ai.analyzedAt ? `${providerLabel} · ${timeAgo(ai.analyzedAt)}` : undefined}
        action={
          <Button
            variant="ghost"
            size="sm"
            icon={RefreshCw}
            loading={isLoading}
            onClick={refresh}
            title="Re-analyze including the conversation"
          >
            Re-analyze
          </Button>
        }
      />
      <CardBody className="space-y-4 text-sm">
        {ai.status === 'pending' && (
          <p className="flex items-center gap-2 text-slate-500">
            <Spinner className="h-4 w-4" /> Analyzing ticket...
          </p>
        )}
        {ai.status === 'failed' && <p className="text-red-600">Analysis failed. Try re-analyzing.</p>}
        {ai.status === 'disabled' && (
          <p className="text-slate-500">AI analysis is disabled on this server.</p>
        )}

        {ai.status === 'completed' && (
          <>
            {ai.summary && (
              <div>
                <h3 className="mb-1 text-xs font-medium tracking-wide text-slate-500 uppercase">Summary</h3>
                <p className="text-slate-800">{ai.summary}</p>
              </div>
            )}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-medium tracking-wide text-slate-500 uppercase">Sentiment</h3>
                <SentimentBadge sentiment={ai.sentiment} />
              </div>
              <SentimentMeter score={ai.sentimentScore} />
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="mb-1 text-xs text-slate-500">Suggested priority</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <PriorityBadge priority={ai.suggestedPriority} />
                  {canManage && ai.suggestedPriority && ai.suggestedPriority !== ticket.priority && (
                    <button
                      type="button"
                      disabled={applying}
                      className="text-xs font-medium text-brand-700 hover:underline"
                      onClick={() => apply('priority', ai.suggestedPriority)}
                    >
                      Apply
                    </button>
                  )}
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-xs text-slate-500">Suggested category</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <CategoryBadge category={ai.suggestedCategory} />
                  {canManage && ai.suggestedCategory && ai.suggestedCategory !== ticket.category && (
                    <button
                      type="button"
                      disabled={applying}
                      className="text-xs font-medium text-brand-700 hover:underline"
                      onClick={() => apply('category', ai.suggestedCategory)}
                    >
                      Apply
                    </button>
                  )}
                </dd>
              </div>
            </dl>
            {ai.keywords?.length > 0 && (
              <div>
                <h3 className="mb-1.5 text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Keywords
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {ai.keywords.map((k) => (
                    <span key={k} className="rounded-md bg-violet-50 px-2 py-0.5 text-xs text-violet-700">
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
