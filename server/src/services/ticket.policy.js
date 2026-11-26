import mongoose from 'mongoose';
import { ROLES } from '../utils/constants.js';

const idOf = (ref) => (ref?._id ?? ref)?.toString() ?? null;

export const isStaff = (user) => user.role === ROLES.ADMIN || user.role === ROLES.AGENT;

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

export function canManage(user, ticket) {
  if (user.role === ROLES.ADMIN) return true;
  if (user.role === ROLES.AGENT) return idOf(ticket.assignedTo) === user.id;
  return false;
}
