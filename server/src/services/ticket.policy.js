import mongoose from 'mongoose';
import { ROLES } from '../utils/constants.js';

/**
 * Row-level access rules for tickets, kept in one place so REST controllers and
 * Socket.IO handlers enforce exactly the same permissions.
 *
 *  admin    - every ticket
 *  agent    - tickets assigned to them + the unassigned queue
 *  customer - only tickets they created
 */
const idOf = (ref) => (ref?._id ?? ref)?.toString() ?? null;

export const isStaff = (user) => user.role === ROLES.ADMIN || user.role === ROLES.AGENT;

/** MongoDB filter restricting a query to the tickets the user may see. */
export function scopeFilter(user) {
  const uid = new mongoose.Types.ObjectId(user.id);
  switch (user.role) {
    case ROLES.ADMIN:
      return {};
    case ROLES.AGENT:
      return { $or: [{ assignedTo: uid }, { assignedTo: null }] };
    default:
      return { customer: uid };
  }
}

export function canView(user, ticket) {
  if (user.role === ROLES.ADMIN) return true;
  if (user.role === ROLES.AGENT) {
    const assignee = idOf(ticket.assignedTo);
    return assignee === null || assignee === user.id;
  }
  return idOf(ticket.customer) === user.id;
}

/** Agents may only modify tickets they own; admins anything; customers their own (with field limits). */
export function canManage(user, ticket) {
  if (user.role === ROLES.ADMIN) return true;
  if (user.role === ROLES.AGENT) return idOf(ticket.assignedTo) === user.id;
  return false;
}
