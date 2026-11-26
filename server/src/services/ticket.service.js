import mongoose from 'mongoose';
import { Ticket } from '../models/Ticket.js';
import { Counter } from '../models/Counter.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { ACTIVE_STATUSES, PRIORITY_WEIGHT, ROLES, TICKET_STATUS } from '../utils/constants.js';
import { canManage, canView, isStaff, scopeFilter } from './ticket.policy.js';
import { runInBackground } from '../utils/backgroundTasks.js';
import { emitTicketEvent, notifyUsers } from '../socket/emitter.js';
import * as ai from './ai/index.js';
import { config } from '../config/env.js';

const { ObjectId } = mongoose.Types;

export const TICKET_POPULATE = [
  { path: 'customer', select: 'name email' },
  { path: 'assignedTo', select: 'name email role' },
  { path: 'history.by', select: 'name role' },
];

// Fields returned by the list endpoint - description is truncated client-side, history is omitted.
const LIST_PROJECTION =
  'ticketNumber subject description category priority priorityWeight status customer assignedTo tags ai.summary ai.sentiment ai.status sla createdAt updatedAt lastActivityAt messageCount resolvedAt';

const SORT_FIELDS = {
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  lastActivityAt: 'lastActivityAt',
  priority: 'priorityWeight',
  status: 'status',
  ticketNumber: 'ticketNumber',
  slaDue: 'sla.resolutionDue',
};

const idOf = (ref) => (ref?._id ?? ref)?.toString();

/** Customers never see internal AI analysis (e.g. "frustrated" sentiment) or staff-only metadata. */
export function serializeTicket(ticket, user) {
  const obj = typeof ticket.toJSON === 'function' ? ticket.toJSON() : { ...ticket };
  if (obj.isOverdue === undefined && obj.sla?.resolutionDue) {
    obj.isOverdue = ACTIVE_STATUSES.includes(obj.status) && new Date(obj.sla.resolutionDue) < new Date();
  }
  if (!isStaff(user)) {
    delete obj.ai;
    delete obj.priorityWeight;
  }
  return obj;
}

async function populateAndSerialize(ticket, user) {
  await ticket.populate(TICKET_POPULATE);
  return serializeTicket(ticket, user);
}

/** Loads a ticket document the user is allowed to see. Invisible tickets yield 404 (no existence leak). */
export async function loadVisibleTicket(user, id) {
  if (!ObjectId.isValid(id)) throw ApiError.notFound('Ticket not found');
  const ticket = await Ticket.findById(id);
  if (!ticket || !canView(user, ticket)) throw ApiError.notFound('Ticket not found');
  return ticket;
}

/** Retries an optimistic-concurrency write a few times (used by background jobs racing with users). */
async function withVersionRetry(fn, attempts = 3) {
  for (let i = 1; ; i += 1) {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof mongoose.Error.VersionError) || i >= attempts) throw err;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Create + AI triage                                                  */
/* ------------------------------------------------------------------ */

export async function createTicket(user, data) {
  const seq = await Counter.next('ticket');
  const ticket = await Ticket.create({
    ticketNumber: `TKT-${seq}`,
    subject: data.subject,
    description: data.description,
    category: data.category ?? 'general',
    priority: data.priority ?? 'medium',
    tags: data.tags ?? [],
    customer: user.id,
    ai: { status: config.ai.enabled ? 'pending' : 'disabled' },
    history: [{ action: 'created', by: user.id, to: TICKET_STATUS.OPEN }],
  });

  const result = await populateAndSerialize(ticket, user);
  emitTicketEvent('ticket:created', ticket);
  notifyUsers(await adminIds(), {
    type: 'ticket_created',
    title: `New ticket ${ticket.ticketNumber}`,
    message: ticket.subject,
    ticketId: ticket.id,
  });

  if (config.ai.enabled) {
    // Respond immediately; AI enrichment arrives over Socket.IO a moment later.
    runInBackground(`triage ${ticket.ticketNumber}`, () =>
      triageTicket(ticket._id, { applyCategory: !data.category, customerPriority: data.priority }),
    );
  }
  return result;
}

/**
 * Runs AI analysis and applies its suggestions:
 *  - category is applied only if the customer didn't pick one
 *  - priority: if the customer picked one, AI may only escalate it to high/urgent (never downgrade a customer's urgency)
 */
export async function triageTicket(ticketId, { applyCategory = false, customerPriority } = {}) {
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) return null;

  let analysis;
  try {
    analysis = await ai.analyzeTicket({ subject: ticket.subject, description: ticket.description });
  } catch {
    await Ticket.updateOne({ _id: ticketId }, { $set: { 'ai.status': 'failed' } });
    return null;
  }

  const updated = await withVersionRetry(async () => {
    const doc = await Ticket.findById(ticketId);
    doc.ai = {
      status: 'completed',
      provider: analysis.provider,
      model: analysis.model,
      summary: analysis.summary,
      sentiment: analysis.sentiment,
      sentimentScore: analysis.sentimentScore,
      suggestedCategory: analysis.category,
      suggestedPriority: analysis.priority,
      keywords: analysis.keywords,
      analyzedAt: new Date(),
    };

    if (applyCategory && doc.category !== analysis.category) {
      doc.history.push({ action: 'category', from: doc.category, to: analysis.category, note: 'AI triage' });
      doc.category = analysis.category;
    }

    // A customer's explicit choice is only overridden by a strong signal (high/urgent), and only upwards.
    const shouldApplyPriority = customerPriority
      ? PRIORITY_WEIGHT[analysis.priority] >= PRIORITY_WEIGHT.high &&
        PRIORITY_WEIGHT[analysis.priority] > PRIORITY_WEIGHT[doc.priority]
      : analysis.priority !== doc.priority;
    // Only touch priority while nobody has started working on the ticket.
    if (shouldApplyPriority && doc.status === TICKET_STATUS.OPEN) {
      doc.history.push({ action: 'priority', from: doc.priority, to: analysis.priority, note: 'AI triage' });
      doc.priority = analysis.priority;
    }
    return doc.save();
  });

  await updated.populate(TICKET_POPULATE);
  emitTicketEvent('ticket:updated', updated);
  return updated;
}

/* ------------------------------------------------------------------ */
/* Read                                                                */
/* ------------------------------------------------------------------ */

export function buildListFilter(user, q) {
  const and = [];
  const scope = scopeFilter(user);
  if (Object.keys(scope).length) and.push(scope);

  if (q.status?.length) and.push({ status: { $in: q.status } });
  if (q.priority?.length) and.push({ priority: { $in: q.priority } });
  if (q.category?.length) and.push({ category: { $in: q.category } });
  if (q.sentiment?.length && isStaff(user)) and.push({ 'ai.sentiment': { $in: q.sentiment } });

  if (q.assignedTo && isStaff(user)) {
    if (q.assignedTo === 'me') and.push({ assignedTo: new ObjectId(user.id) });
    else if (q.assignedTo === 'unassigned') and.push({ assignedTo: null });
    else and.push({ assignedTo: new ObjectId(q.assignedTo) });
  }
  if (q.customer && isStaff(user)) and.push({ customer: new ObjectId(q.customer) });

  if (q.overdue !== undefined) {
    const overdue = { status: { $in: ACTIVE_STATUSES }, 'sla.resolutionDue': { $lt: new Date() } };
    and.push(q.overdue ? overdue : { $nor: [overdue] });
  }

  if (q.from || q.to) {
    const createdAt = {};
    if (q.from) createdAt.$gte = q.from;
    if (q.to) createdAt.$lte = q.to;
    and.push({ createdAt });
  }

  if (q.search) {
    // Ticket numbers are matched exactly; everything else uses the weighted full-text index.
    if (/^tkt-\d+$/i.test(q.search)) and.push({ ticketNumber: q.search.toUpperCase() });
    else if (/^\d+$/.test(q.search)) and.push({ ticketNumber: `TKT-${q.search}` });
    else and.push({ $text: { $search: q.search } });
  }

  return and.length ? { $and: and } : {};
}

export async function listTickets(user, q) {
  const filter = buildListFilter(user, q);
  const dir = q.order === 'asc' ? 1 : -1;
  const sort = { [SORT_FIELDS[q.sortBy]]: dir };
  if (q.sortBy !== 'createdAt') sort.createdAt = -1; // stable tiebreaker
  sort._id = dir;

  const skip = (q.page - 1) * q.limit;

  // Page + total run in parallel; lean() skips document hydration for faster reads.
  const [items, total] = await Promise.all([
    Ticket.find(filter)
      .select(LIST_PROJECTION)
      .sort(sort)
      .skip(skip)
      .limit(q.limit)
      .populate([
        { path: 'customer', select: 'name email' },
        { path: 'assignedTo', select: 'name email' },
      ])
      .lean({ virtuals: false }),
    Ticket.countDocuments(filter),
  ]);

  return {
    items: items.map((t) => {
      const out = serializeTicket(t, user);
      out.id = t._id.toString();
      if (out.description?.length > 220) out.description = `${out.description.slice(0, 220)}...`;
      return out;
    }),
    pagination: {
      page: q.page,
      limit: q.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
      hasNextPage: skip + items.length < total,
      hasPrevPage: q.page > 1,
    },
  };
}

export async function getTicket(user, id) {
  const ticket = await loadVisibleTicket(user, id);
  return populateAndSerialize(ticket, user);
}

/** Status counts for the current user's scope (powers the role dashboards). */
export async function getTicketStats(user) {
  const scope = scopeFilter(user);
  const now = new Date();
  const [result] = await Ticket.aggregate([
    { $match: scope },
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byPriority: [
          { $match: { status: { $in: ACTIVE_STATUSES } } },
          { $group: { _id: '$priority', count: { $sum: 1 } } },
        ],
        overdue: [
          { $match: { status: { $in: ACTIVE_STATUSES }, 'sla.resolutionDue': { $lt: now } } },
          { $count: 'count' },
        ],
        unassigned: [{ $match: { assignedTo: null, status: { $in: ACTIVE_STATUSES } } }, { $count: 'count' }],
        total: [{ $count: 'count' }],
        ...(user.role === ROLES.AGENT && {
          mine: [{ $match: { assignedTo: new ObjectId(user.id), status: { $in: ACTIVE_STATUSES } } }, { $count: 'count' }],
        }),
      },
    },
  ]);

  const toMap = (arr) => Object.fromEntries(arr.map((x) => [x._id, x.count]));
  const byStatus = toMap(result.byStatus);
  return {
    total: result.total[0]?.count ?? 0,
    active: ACTIVE_STATUSES.reduce((n, s) => n + (byStatus[s] ?? 0), 0),
    byStatus,
    byPriority: toMap(result.byPriority),
    overdue: result.overdue[0]?.count ?? 0,
    unassigned: result.unassigned[0]?.count ?? 0,
    assignedToMe: result.mine?.[0]?.count ?? 0,
  };
}

/* ------------------------------------------------------------------ */
/* Update                                                              */
/* ------------------------------------------------------------------ */

const CUSTOMER_EDITABLE = new Set(['subject', 'description', 'status']);

function assertCustomerChange(ticket, data) {
  const forbidden = Object.keys(data).filter((k) => !CUSTOMER_EDITABLE.has(k));
  if (forbidden.length) throw ApiError.forbidden(`Customers cannot change: ${forbidden.join(', ')}`);

  if ((data.subject || data.description) && ticket.status !== TICKET_STATUS.OPEN) {
    throw ApiError.badRequest('Ticket details can only be edited while the ticket is open');
  }
  if (data.status && data.status !== ticket.status) {
    const reopening = data.status === TICKET_STATUS.OPEN && [TICKET_STATUS.RESOLVED, TICKET_STATUS.CLOSED].includes(ticket.status);
    const closing = data.status === TICKET_STATUS.CLOSED;
    if (!reopening && !closing) throw ApiError.forbidden('Customers can only close or reopen their tickets');
  }
}

export async function updateTicket(user, id, data) {
  const ticket = await loadVisibleTicket(user, id);

  if (user.role === ROLES.CUSTOMER) assertCustomerChange(ticket, data);
  else if (!canManage(user, ticket)) throw ApiError.forbidden('Claim this ticket before updating it');

  const tracked = ['status', 'priority', 'category'];
  for (const [key, value] of Object.entries(data)) {
    if (tracked.includes(key) && ticket[key] !== value) {
      ticket.history.push({ action: key, from: ticket[key], to: value, by: user.id });
    }
    ticket[key] = value;
  }
  ticket.lastActivityAt = new Date();
  await ticket.save();

  const result = await populateAndSerialize(ticket, user);
  emitTicketEvent('ticket:updated', ticket);

  if (data.status) {
    const recipients = user.role === ROLES.CUSTOMER ? [idOf(ticket.assignedTo)] : [idOf(ticket.customer)];
    notifyUsers(recipients, {
      type: 'ticket_status',
      title: `${ticket.ticketNumber} is now ${data.status.replaceAll('_', ' ')}`,
      message: ticket.subject,
      ticketId: ticket.id,
    });
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Assignment                                                          */
/* ------------------------------------------------------------------ */

/** Picks the active agent with the fewest active tickets (simple, fair load balancing). */
export async function findLeastLoadedAgent() {
  const agents = await User.find({ role: ROLES.AGENT, isActive: true }).select('_id name').sort({ name: 1 }).lean();
  if (!agents.length) throw ApiError.badRequest('No active agents available for assignment');

  const loads = await Ticket.aggregate([
    { $match: { assignedTo: { $in: agents.map((a) => a._id) }, status: { $in: ACTIVE_STATUSES } } },
    { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
  ]);
  const loadOf = new Map(loads.map((l) => [l._id.toString(), l.count]));
  return agents.reduce((best, a) => ((loadOf.get(a._id.toString()) ?? 0) < (loadOf.get(best._id.toString()) ?? 0) ? a : best));
}

export async function assignTicket(user, id, { agentId, auto }) {
  const ticket = await loadVisibleTicket(user, id);
  const previous = idOf(ticket.assignedTo) ?? null;
  let targetId;

  if (user.role === ROLES.AGENT) {
    // Agents can claim an unassigned ticket, or release their own.
    if (agentId === null) {
      if (previous !== user.id) throw ApiError.forbidden('You can only release tickets assigned to you');
      targetId = null;
    } else {
      if (agentId && agentId !== user.id) throw ApiError.forbidden('Agents can only assign tickets to themselves');
      if (previous && previous !== user.id) throw ApiError.conflict('Ticket is already assigned to another agent');
      targetId = user.id;
    }
  } else if (auto || agentId === undefined) {
    targetId = (await findLeastLoadedAgent())._id.toString();
  } else if (agentId === null) {
    targetId = null;
  } else {
    const agent = await User.findOne({ _id: agentId, isActive: true, role: { $in: [ROLES.AGENT, ROLES.ADMIN] } }).lean();
    if (!agent) throw ApiError.badRequest('Assignee must be an active agent or admin');
    targetId = agentId;
  }

  if (previous === targetId) return populateAndSerialize(ticket, user);

  ticket.assignedTo = targetId;
  ticket.history.push({ action: 'assigned', from: previous, to: targetId, by: user.id, note: auto ? 'auto-assign' : undefined });
  if (targetId && ticket.status === TICKET_STATUS.OPEN) {
    ticket.history.push({ action: 'status', from: ticket.status, to: TICKET_STATUS.IN_PROGRESS, by: user.id });
    ticket.status = TICKET_STATUS.IN_PROGRESS;
  }
  ticket.lastActivityAt = new Date();
  // optimisticConcurrency => two agents claiming the same ticket at once: the second save gets a 409.
  await ticket.save();

  const result = await populateAndSerialize(ticket, user);
  emitTicketEvent('ticket:updated', ticket, { extraUserIds: [previous], notifyAgentQueue: previous === null });
  if (targetId && targetId !== user.id) {
    notifyUsers([targetId], {
      type: 'ticket_assigned',
      title: `${ticket.ticketNumber} assigned to you`,
      message: ticket.subject,
      ticketId: ticket.id,
    });
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Rating / delete                                                     */
/* ------------------------------------------------------------------ */

export async function rateTicket(user, id, { score, comment }) {
  const ticket = await loadVisibleTicket(user, id);
  if (idOf(ticket.customer) !== user.id) throw ApiError.forbidden('Only the ticket owner can rate it');
  if (![TICKET_STATUS.RESOLVED, TICKET_STATUS.CLOSED].includes(ticket.status)) {
    throw ApiError.badRequest('Only resolved or closed tickets can be rated');
  }
  ticket.rating = { score, comment, ratedAt: new Date() };
  ticket.history.push({ action: 'rated', to: score, by: user.id });
  await ticket.save();
  emitTicketEvent('ticket:updated', ticket);
  return populateAndSerialize(ticket, user);
}

export async function deleteTicket(user, id) {
  const ticket = await loadVisibleTicket(user, id);
  await Promise.all([Message.deleteMany({ ticket: ticket._id }), ticket.deleteOne()]);
  emitTicketEvent('ticket:deleted', { _id: ticket._id, customer: ticket.customer, assignedTo: ticket.assignedTo });
}

/* ------------------------------------------------------------------ */
/* AI actions (staff)                                                  */
/* ------------------------------------------------------------------ */

async function conversationFor(ticketId) {
  const messages = await Message.find({ ticket: ticketId })
    .sort({ createdAt: -1 })
    .limit(30)
    .populate('sender', 'name role')
    .lean();
  return messages.reverse().map((m) => ({ body: m.body, isInternal: m.isInternal, senderRole: m.sender?.role ?? 'unknown' }));
}

/** Re-runs analysis including the conversation so far. Stores suggestions only - nothing is auto-applied. */
export async function reanalyzeTicket(user, id) {
  const ticket = await loadVisibleTicket(user, id);
  const messages = await conversationFor(ticket._id);
  const analysis = await ai.analyzeTicket({ subject: ticket.subject, description: ticket.description, messages });

  const updated = await withVersionRetry(async () => {
    const doc = await Ticket.findById(ticket._id);
    doc.ai = {
      status: 'completed',
      provider: analysis.provider,
      model: analysis.model,
      summary: analysis.summary,
      sentiment: analysis.sentiment,
      sentimentScore: analysis.sentimentScore,
      suggestedCategory: analysis.category,
      suggestedPriority: analysis.priority,
      keywords: analysis.keywords,
      analyzedAt: new Date(),
    };
    return doc.save();
  });

  emitTicketEvent('ticket:updated', updated);
  return populateAndSerialize(updated, user);
}

export async function suggestReplyForTicket(user, id) {
  const ticket = await loadVisibleTicket(user, id);
  await ticket.populate('customer', 'name');
  const messages = await conversationFor(ticket._id);
  const { reply, provider, model } = await ai.suggestReply({
    ticket: ticket.toObject(),
    messages,
    customerName: ticket.customer?.name ?? 'Customer',
    agentName: user.name,
  });
  return { reply, provider, model };
}

async function adminIds() {
  const admins = await User.find({ role: ROLES.ADMIN, isActive: true }).select('_id').lean();
  return admins.map((a) => a._id.toString());
}
