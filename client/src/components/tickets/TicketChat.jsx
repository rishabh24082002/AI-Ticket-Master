import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { Lock, Send, Sparkles } from 'lucide-react';
import {
  appendMessage,
  useGetMessagesQuery,
  useLazyGetMessagesQuery,
  useSendMessageMutation,
  useSuggestReplyMutation,
} from '../../services/ticketsApi';
import { useTicketRoom } from '../../hooks/useTicketRoom';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ErrorState } from '../ui/Feedback';
import { Spinner } from '../ui/Spinner';
import { errorMessage, formatDateTime, timeAgo } from '../../utils/format';

function MessageBubble({ message, isMine }) {
  const role = message.sender?.role;
  return (
    <li className={clsx('flex gap-3', isMine && 'flex-row-reverse')}>
      <Avatar name={message.sender?.name} size="sm" />
      <div className={clsx('max-w-[85%] sm:max-w-[75%]', isMine && 'items-end text-right')}>
        <div className={clsx('mb-1 flex items-center gap-2 text-xs text-slate-500', isMine && 'justify-end')}>
          <span className="font-medium text-slate-700">{message.sender?.name}</span>
          {role && role !== 'customer' && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase">{role}</span>
          )}
          <time dateTime={message.createdAt} title={formatDateTime(message.createdAt)}>
            {timeAgo(message.createdAt)}
          </time>
        </div>
        <div
          className={clsx(
            'rounded-2xl px-4 py-2.5 text-left text-sm whitespace-pre-wrap break-words',
            message.isInternal
              ? 'border border-dashed border-amber-300 bg-amber-50 text-amber-950'
              : isMine
                ? 'bg-brand-600 text-white'
                : 'bg-slate-100 text-slate-900',
          )}
        >
          {message.isInternal && (
            <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold tracking-wide text-amber-700 uppercase">
              <Lock className="h-3 w-3" /> Internal note
            </span>
          )}
          {message.body}
        </div>
        {message.aiAssisted && (
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-violet-600">
            <Sparkles className="h-3 w-3" /> AI-assisted
          </span>
        )}
      </div>
    </li>
  );
}

export function TicketChat({ ticket, currentUser, isStaff, canReply }) {
  const ticketId = ticket._id;
  const dispatch = useDispatch();
  const { data, isLoading, error, refetch } = useGetMessagesQuery({ ticketId });
  const [loadOlder, { isFetching: loadingOlder }] = useLazyGetMessagesQuery();
  const [older, setOlder] = useState({ messages: [], hasMore: null });
  const [sendRest] = useSendMessageMutation();
  const [suggestReply, { isLoading: suggesting }] = useSuggestReplyMutation();
  const { typingUsers, setTyping, socket } = useTicketRoom(ticketId);

  const [body, setBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [aiAssisted, setAiAssisted] = useState(false);
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);
  const typingTimer = useRef(null);

  const messages = [...older.messages, ...(data?.messages ?? [])];
  const hasMore = older.hasMore ?? data?.hasMore;

  const latestId = data?.messages?.at(-1)?._id;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [latestId, typingUsers.length]);

  const handleLoadOlder = async () => {
    const before = messages[0]?.createdAt;
    const res = await loadOlder({ ticketId, before, limit: 30 })
      .unwrap()
      .catch(() => null);
    if (res) setOlder((o) => ({ messages: [...res.messages, ...o.messages], hasMore: res.hasMore }));
  };

  const handleChange = (e) => {
    setBody(e.target.value);
    setTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(false), 1500);
  };

  const send = async () => {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    clearTimeout(typingTimer.current);
    setTyping(false);
    const payload = { ticketId, body: text, isInternal: isStaff && isInternal, aiAssisted };
    try {
      if (socket?.connected) {
        const ack = await socket.timeout(8000).emitWithAck('message:send', payload);
        if (!ack.ok) throw new Error(ack.error);
        dispatch(appendMessage(ticketId, ack.message));
      } else {
        await sendRest(payload).unwrap();
      }
      setBody('');
      setAiAssisted(false);
    } catch (err) {
      toast.error(errorMessage(err, 'Message could not be sent'));
    } finally {
      setSending(false);
    }
  };

  const handleSuggest = async () => {
    try {
      const res = await suggestReply(ticketId).unwrap();
      setBody(res.reply);
      setAiAssisted(true);
      setIsInternal(false);
      toast.success(
        res.provider === 'claude'
          ? 'Draft generated by Claude - review before sending'
          : 'Draft generated - review before sending',
      );
    } catch (err) {
      toast.error(errorMessage(err, 'Could not generate a suggestion'));
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="flex h-[32rem] flex-col lg:h-[36rem]">
      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite">
        {isLoading && (
          <div className="flex justify-center py-10 text-slate-400">
            <Spinner />
          </div>
        )}
        {error && <ErrorState error={error} onRetry={refetch} />}
        {hasMore && (
          <div className="mb-4 flex justify-center">
            <Button variant="ghost" size="sm" loading={loadingOlder} onClick={handleLoadOlder}>
              Load earlier messages
            </Button>
          </div>
        )}
        {!isLoading && !error && messages.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-500">
            No replies yet. {isStaff ? 'Start the conversation below.' : 'Our team will respond soon.'}
          </p>
        )}
        <ul className="space-y-5">
          {messages.map((m) => (
            <MessageBubble key={m._id} message={m} isMine={m.sender?._id === currentUser._id} />
          ))}
        </ul>
        {typingUsers.length > 0 && (
          <p className="mt-4 flex items-center gap-2 text-xs text-slate-500" aria-live="polite">
            <span className="flex gap-0.5" aria-hidden>
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
            </span>
            {typingUsers.map((u) => u.name).join(', ')} {typingUsers.length > 1 ? 'are' : 'is'} typing...
          </p>
        )}
      </div>

      {canReply ? (
        <div className="border-t border-slate-100 p-3 sm:p-4">
          <textarea
            value={body}
            onChange={handleChange}
            onKeyDown={onKeyDown}
            rows={3}
            maxLength={5000}
            placeholder={
              isInternal
                ? 'Write an internal note (only visible to staff)...'
                : 'Write a reply... (Enter to send, Shift+Enter for a new line)'
            }
            aria-label="Message"
            className={clsx(
              'w-full resize-none rounded-lg border px-3 py-2 text-sm focus:ring-2 focus:outline-none',
              isInternal
                ? 'border-amber-300 bg-amber-50/50 focus:ring-amber-400/30'
                : 'border-slate-300 focus:border-brand-500 focus:ring-brand-500/20',
            )}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {isStaff && (
              <>
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    checked={isInternal}
                    onChange={(e) => setIsInternal(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-amber-500"
                  />
                  Internal note
                </label>
                <Button variant="ai" size="sm" icon={Sparkles} loading={suggesting} onClick={handleSuggest}>
                  Suggest reply
                </Button>
              </>
            )}
            <div className="flex-1" />
            <span className="text-xs text-slate-400 tabular">{body.length}/5000</span>
            <Button size="sm" icon={Send} loading={sending} disabled={!body.trim()} onClick={send}>
              {isInternal ? 'Add note' : 'Send'}
            </Button>
          </div>
        </div>
      ) : (
        <p className="border-t border-slate-100 p-4 text-center text-sm text-slate-500">
          {ticket.status === 'closed'
            ? 'This ticket is closed. Reopen it to continue the conversation.'
            : 'Claim this ticket to reply.'}
        </p>
      )}
    </div>
  );
}
