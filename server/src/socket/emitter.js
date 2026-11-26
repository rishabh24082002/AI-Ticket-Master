/**
 * Thin wrapper around the Socket.IO server so services can publish events without importing
 * the transport. When no io instance is registered (unit/integration tests) every call is a no-op.
 *
 * Room layout:
 *   user:<id>             - every socket of one user (notifications)
 *   role:admin|agent      - all staff of a role
 *   ticket:<id>           - everyone currently viewing a ticket (customer + staff)
 *   ticket:<id>:staff     - staff viewing a ticket (receives internal notes)
 */
let io = null;

export const registerIO = (instance) => {
  io = instance;
};
export const getIO = () => io;

export const rooms = {
  user: (id) => `user:${id}`,
  role: (role) => `role:${role}`,
  ticket: (id) => `ticket:${id}`,
  ticketStaff: (id) => `ticket:${id}:staff`,
};

const idOf = (ref) => (ref?._id ?? ref)?.toString();

/** Staff who should hear about a change to this ticket's metadata. */
function staffAudience(ticket, { extraUserIds = [], notifyAgentQueue = false }) {
  const targets = new Set([rooms.role('admin')]);
  const assignee = idOf(ticket.assignedTo);
  // Unassigned tickets live in the shared agent queue; a claim must also reach the queue so it disappears.
  if (assignee) targets.add(rooms.user(assignee));
  if (!assignee || notifyAgentQueue) targets.add(rooms.role('agent'));
  for (const id of extraUserIds) if (id) targets.add(rooms.user(id));
  return [...targets];
}

/**
 * Staff receive the full ticket; the customer receives a copy without staff-only fields
 * (AI sentiment/summary), mirroring what the REST API returns to each role.
 */
export function emitTicketEvent(event, ticket, options = {}) {
  if (!io) return;
  const full = typeof ticket.toJSON === 'function' ? ticket.toJSON() : { ...ticket };
  const { ai: _ai, priorityWeight: _pw, ...customerView } = full;
  const customerRoom = rooms.user(idOf(ticket.customer));

  io.to(staffAudience(ticket, options)).except(customerRoom).emit(event, { ticket: full });
  io.to(customerRoom).emit(event, { ticket: customerView });
  io.to(rooms.role('admin')).emit('analytics:invalidate');
}

export function emitMessage(message, ticket) {
  if (!io) return;
  const ticketId = idOf(ticket);
  const room = message.isInternal ? rooms.ticketStaff(ticketId) : rooms.ticket(ticketId);
  io.to(room).emit('message:new', { ticketId, message });
}

export function notifyUsers(userIds, notification) {
  if (!io) return;
  const targets = [...new Set(userIds.filter(Boolean).map(String))].map(rooms.user);
  if (targets.length) io.to(targets).emit('notification', { ...notification, at: new Date().toISOString() });
}
