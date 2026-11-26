import { Link, useNavigate, useParams } from 'react-router';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { useDeleteTicketMutation, useGetTicketQuery } from '../services/ticketsApi';
import { selectUser } from '../features/auth/authSlice';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { CategoryBadge, OverdueBadge, PriorityBadge, StatusBadge } from '../components/ui/Badge';
import { ErrorState } from '../components/ui/Feedback';
import { PageLoader } from '../components/ui/Spinner';
import { Avatar } from '../components/ui/Avatar';
import { TicketChat } from '../components/tickets/TicketChat';
import { AIInsightsPanel } from '../components/tickets/AIInsightsPanel';
import { CustomerTicketActions, StaffTicketActions } from '../components/tickets/TicketActions';
import { HistoryCard, RatingCard, SlaCard } from '../components/tickets/TicketMeta';
import { errorMessage, formatDateTime } from '../utils/format';
import { ROLES } from '../utils/constants';

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useSelector(selectUser);
  const { data: ticket, isLoading, error, refetch } = useGetTicketQuery(id);
  const [deleteTicket, { isLoading: deleting }] = useDeleteTicketMutation();

  if (isLoading) return <PageLoader label="Loading ticket..." />;
  if (error) {
    return (
      <Card>
        <ErrorState error={error} onRetry={error.status === 404 ? undefined : refetch} />
        <div className="pb-8 text-center">
          <Link to="/tickets" className="text-sm font-medium text-brand-700 hover:underline">
            Back to tickets
          </Link>
        </div>
      </Card>
    );
  }

  const isStaff = user.role !== ROLES.CUSTOMER;
  const isAdmin = user.role === ROLES.ADMIN;
  const assigneeId = ticket.assignedTo?._id;
  const canManage = isAdmin || (user.role === ROLES.AGENT && assigneeId === user._id);
  const canReply =
    ticket.status !== 'closed' && (!isStaff || isAdmin || !assigneeId || assigneeId === user._id);

  const handleDelete = async () => {
    if (!window.confirm(`Delete ${ticket.ticketNumber} and its conversation? This cannot be undone.`)) return;
    try {
      await deleteTicket(ticket._id).unwrap();
      toast.success('Ticket deleted');
      navigate('/tickets');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => navigate(-1)}>
          Back
        </Button>
        {isAdmin && (
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            loading={deleting}
            onClick={handleDelete}
            className="text-red-600 hover:bg-red-50"
          >
            Delete
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardBody>
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                <span className="font-medium text-slate-700">{ticket.ticketNumber}</span>
                <StatusBadge status={ticket.status} />
                <PriorityBadge priority={ticket.priority} />
                <CategoryBadge category={ticket.category} />
                {ticket.isOverdue && <OverdueBadge />}
              </div>
              <h1 className="mt-3 text-xl font-semibold text-slate-900 sm:text-2xl">{ticket.subject}</h1>
              <div className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                <Avatar name={ticket.customer?.name} size="sm" />
                <span>
                  <span className="font-medium text-slate-700">{ticket.customer?.name}</span> opened this on{' '}
                  {formatDateTime(ticket.createdAt)}
                </span>
              </div>
              <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
                {ticket.description}
              </p>
              {ticket.tags?.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {ticket.tags.map((t) => (
                    <span key={t} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Conversation"
              subtitle={ticket.assignedTo ? `Handled by ${ticket.assignedTo.name}` : 'Waiting for an agent'}
            />
            <TicketChat ticket={ticket} currentUser={user} isStaff={isStaff} canReply={canReply} />
          </Card>
        </div>

        <aside className="space-y-6">
          {isStaff ? (
            <StaffTicketActions ticket={ticket} user={user} canManage={canManage} />
          ) : (
            <CustomerTicketActions ticket={ticket} />
          )}
          {isStaff && <AIInsightsPanel ticket={ticket} canManage={canManage} />}
          <RatingCard ticket={ticket} canRate={!isStaff && ['resolved', 'closed'].includes(ticket.status)} />
          <SlaCard ticket={ticket} />
          <HistoryCard ticket={ticket} />
        </aside>
      </div>
    </>
  );
}
