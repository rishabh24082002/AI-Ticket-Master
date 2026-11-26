import { Message } from '../models/Message.js';
import { Ticket } from '../models/Ticket.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES, TICKET_STATUS } from '../utils/constants.js';
import { isStaff } from './ticket.policy.js';
import { loadVisibleTicket } from './ticket.service.js';
import { emitMessage, emitTicketEvent, notifyUsers } from '../socket/emitter.js';

const idOf = (ref) => (ref?._id ?? ref)?.toString();

/** Cursor-paginated conversation (newest page first, returned oldest -> newest). */
export async function listMessages(user, ticketId, { before, limit }) {
  const ticket = await loadVisibleTicket(user, ticketId);
  const filter = { ticket: ticket._id };
  if (!isStaff(user)) filter.isInternal = false;
  if (before) filter.createdAt = { $lt: before };

  const docs = await Message.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit + 1) // fetch one extra to know whether an older page exists
    .populate('sender', 'name role')
    .lean();

  const hasMore = docs.length > limit;
  return { messages: docs.slice(0, limit).reverse(), hasMore };
}

/**
 * Creates a message and applies the conversation side-effects atomically:
 *  - staff public reply   -> records first response time, moves ticket to "waiting on customer"
 *  - customer reply       -> moves a waiting/resolved ticket back into the agent's court
 *  - agent replying on an unassigned ticket claims it
 * Used by both the REST endpoint and the Socket.IO `message:send` handler.
 */
export async function createMessage(user, ticketId, { body, isInternal = false, aiAssisted = false }) {
  const ticket = await loadVisibleTicket(user, ticketId);
  const staff = isStaff(user);

  if (!staff && isInternal) throw ApiError.forbidden('Customers cannot post internal notes');
  if (ticket.status === TICKET_STATUS.CLOSED) {
    throw ApiError.conflict('This ticket is closed. Reopen it to continue the conversation.');
  }
  if (user.role === ROLES.AGENT && ticket.assignedTo && idOf(ticket.assignedTo) !== user.id) {
    throw ApiError.forbidden('This ticket is assigned to another agent');
  }

  const message = await Message.create({
    ticket: ticket._id,
    sender: user.id,
    body,
    isInternal: staff ? isInternal : false,
    aiAssisted: staff ? aiAssisted : false,
  });

  // Ticket side-effects use atomic conditional updates so they never clash with concurrent edits.
  const now = new Date();
  const ops = [Ticket.updateOne({ _id: ticket._id }, { $inc: { messageCount: 1 }, $set: { lastActivityAt: now } })];

  if (staff && !isInternal) {
    ops.push(Ticket.updateOne({ _id: ticket._id, firstResponseAt: null }, { $set: { firstResponseAt: now } }));
    ops.push(
      Ticket.updateOne(
        { _id: ticket._id, status: { $in: [TICKET_STATUS.OPEN, TICKET_STATUS.IN_PROGRESS] } },
        {
          $set: { status: TICKET_STATUS.WAITING_ON_CUSTOMER },
          $push: { history: { action: 'status', from: ticket.status, to: TICKET_STATUS.WAITING_ON_CUSTOMER, by: user.id, at: now } },
        },
      ),
    );
  }
  if (user.role === ROLES.AGENT && !ticket.assignedTo) {
    ops.push(
      Ticket.updateOne(
        { _id: ticket._id, assignedTo: null },
        { $set: { assignedTo: user.id }, $push: { history: { action: 'assigned', from: null, to: user.id, by: user.id, at: now, note: 'claimed by reply' } } },
      ),
    );
  }
  if (!staff && [TICKET_STATUS.WAITING_ON_CUSTOMER, TICKET_STATUS.RESOLVED].includes(ticket.status)) {
    const next = ticket.assignedTo ? TICKET_STATUS.IN_PROGRESS : TICKET_STATUS.OPEN;
    ops.push(
      Ticket.updateOne(
        { _id: ticket._id, status: ticket.status },
        {
          $set: { status: next },
          $unset: { resolvedAt: 1 },
          $push: { history: { action: 'status', from: ticket.status, to: next, by: user.id, at: now } },
        },
      ),
    );
  }
  await Promise.all(ops);

  await message.populate('sender', 'name role');
  const payload = message.toJSON();
  emitMessage(payload, ticket._id);

  const updatedTicket = await Ticket.findById(ticket._id).populate([
    { path: 'customer', select: 'name email' },
    { path: 'assignedTo', select: 'name email role' },
  ]);
  emitTicketEvent('ticket:updated', updatedTicket, { notifyAgentQueue: !ticket.assignedTo });

  if (!isInternal) {
    const recipient = staff ? idOf(updatedTicket.customer) : idOf(updatedTicket.assignedTo);
    notifyUsers([recipient], {
      type: 'new_message',
      title: `New reply on ${updatedTicket.ticketNumber}`,
      message: body.length > 120 ? `${body.slice(0, 117)}...` : body,
      ticketId: updatedTicket.id,
    });
  }

  return payload;
}
