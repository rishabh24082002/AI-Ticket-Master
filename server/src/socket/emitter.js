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

function staffAudience(ticket, { extraUserIds = [], notifyAgentQueue = false }) {
  const targets = new Set([rooms.role('admin')]);
  const assignee = idOf(ticket.assignedTo);
  if (assignee) targets.add(rooms.user(assignee));
  if (!assignee || notifyAgentQueue) targets.add(rooms.role('agent'));
  for (const id of extraUserIds) if (id) targets.add(rooms.user(id));
  return [...targets];
}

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
