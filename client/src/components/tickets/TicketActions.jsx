import toast from 'react-hot-toast';
import { Hand, RotateCcw, Shuffle, UserMinus, XCircle } from 'lucide-react';
import { useAssignTicketMutation, useUpdateTicketMutation } from '../../services/ticketsApi';
import { useGetAgentsQuery } from '../../services/usersApi';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Select } from '../ui/Field';
import { Button } from '../ui/Button';
import { CATEGORIES, PRIORITIES, ROLES, STATUSES } from '../../utils/constants';
import { errorMessage } from '../../utils/format';

export function StaffTicketActions({ ticket, user, canManage }) {
  const [updateTicket, { isLoading: updating }] = useUpdateTicketMutation();
  const [assignTicket, { isLoading: assigning }] = useAssignTicketMutation();
  const isAdmin = user.role === ROLES.ADMIN;
  const { data: agents = [] } = useGetAgentsQuery(undefined, { skip: !isAdmin });
  const assigneeId = ticket.assignedTo?._id ?? '';
  const isMine = assigneeId === user._id;

  const run = async (promise, success) => {
    try {
      await promise.unwrap();
      toast.success(success);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const change = (field) => (e) =>
    run(updateTicket({ id: ticket._id, [field]: e.target.value }), 'Ticket updated');

  return (
    <Card>
      <CardHeader title="Manage ticket" />
      <CardBody className="space-y-4">
        {!canManage && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Claim this ticket to change its status or priority.
          </p>
        )}
        <Select
          label="Status"
          options={STATUSES}
          value={ticket.status}
          onChange={change('status')}
          disabled={!canManage || updating}
        />
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Priority"
            options={PRIORITIES}
            value={ticket.priority}
            onChange={change('priority')}
            disabled={!canManage || updating}
          />
          <Select
            label="Category"
            options={CATEGORIES}
            value={ticket.category}
            onChange={change('category')}
            disabled={!canManage || updating}
          />
        </div>

        <div className="border-t border-slate-100 pt-4">
          {isAdmin ? (
            <div className="space-y-2">
              <Select
                label="Assignee"
                placeholder="Unassigned"
                value={assigneeId}
                disabled={assigning}
                options={agents.map((a) => ({
                  value: a._id,
                  label: `${a.name} (${a.role === 'admin' ? 'admin, ' : ''}${a.activeTickets} active)`,
                }))}
                onChange={(e) =>
                  run(
                    assignTicket({ id: ticket._id, agentId: e.target.value || null }),
                    e.target.value ? 'Ticket assigned' : 'Ticket unassigned',
                  )
                }
              />
              <Button
                variant="secondary"
                size="sm"
                icon={Shuffle}
                loading={assigning}
                className="w-full"
                onClick={() =>
                  run(assignTicket({ id: ticket._id, auto: true }), 'Auto-assigned to least busy agent')
                }
              >
                Auto-assign (least busy agent)
              </Button>
            </div>
          ) : !ticket.assignedTo ? (
            <Button
              icon={Hand}
              className="w-full"
              loading={assigning}
              onClick={() => run(assignTicket({ id: ticket._id }), 'Ticket claimed')}
            >
              Claim ticket
            </Button>
          ) : isMine ? (
            <Button
              variant="secondary"
              icon={UserMinus}
              className="w-full"
              loading={assigning}
              onClick={() => run(assignTicket({ id: ticket._id, agentId: null }), 'Ticket released to queue')}
            >
              Release to queue
            </Button>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}

export function CustomerTicketActions({ ticket }) {
  const [updateTicket, { isLoading }] = useUpdateTicketMutation();
  const finished = ['resolved', 'closed'].includes(ticket.status);

  const setStatus = async (status) => {
    try {
      await updateTicket({ id: ticket._id, status }).unwrap();
      toast.success(status === 'closed' ? 'Ticket closed' : 'Ticket reopened');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card>
      <CardBody className="flex flex-col gap-2">
        {finished && (
          <Button variant="secondary" icon={RotateCcw} loading={isLoading} onClick={() => setStatus('open')}>
            Reopen ticket
          </Button>
        )}
        {ticket.status !== 'closed' && (
          <Button variant="secondary" icon={XCircle} loading={isLoading} onClick={() => setStatus('closed')}>
            {finished ? 'Close ticket' : 'Close - my issue is solved'}
          </Button>
        )}
      </CardBody>
    </Card>
  );
}
