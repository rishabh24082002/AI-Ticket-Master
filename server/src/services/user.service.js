import { User } from '../models/User.js';
import { Ticket } from '../models/Ticket.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../validators/common.js';
import { ACTIVE_STATUSES, ROLES } from '../utils/constants.js';

export async function listUsers(q) {
  const filter = {};
  if (q.role) filter.role = q.role;
  if (q.isActive !== undefined) filter.isActive = q.isActive;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const skip = (q.page - 1) * q.limit;
  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ [q.sortBy]: q.order === 'asc' ? 1 : -1, _id: 1 })
      .skip(skip)
      .limit(q.limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    items: items.map(({ __v, tokenVersion, password, ...u }) => ({ ...u, id: u._id.toString() })),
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

/** Active agents/admins with their current open workload - used by the assignment dropdown. */
export async function listAssignableAgents() {
  const agents = await User.find({ role: { $in: [ROLES.AGENT, ROLES.ADMIN] }, isActive: true })
    .select('name email role')
    .sort({ role: -1, name: 1 })
    .lean();

  const loads = await Ticket.aggregate([
    { $match: { assignedTo: { $in: agents.map((a) => a._id) }, status: { $in: ACTIVE_STATUSES } } },
    { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
  ]);
  const loadOf = new Map(loads.map((l) => [l._id.toString(), l.count]));
  return agents.map((a) => ({ ...a, id: a._id.toString(), activeTickets: loadOf.get(a._id.toString()) ?? 0 }));
}

export async function createUser(data) {
  if (await User.exists({ email: data.email })) throw ApiError.conflict('An account with this email already exists');
  const user = await User.create(data);
  return user.toJSON();
}

export async function getUser(id) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  return user.toJSON();
}

export async function updateUser(actor, id, data) {
  if (actor.id === id && (data.role && data.role !== ROLES.ADMIN || data.isActive === false)) {
    throw ApiError.badRequest('You cannot demote or deactivate your own account');
  }
  const user = await User.findById(id).select('+tokenVersion');
  if (!user) throw ApiError.notFound('User not found');

  const roleChanged = data.role && data.role !== user.role;
  Object.assign(user, data);
  // Role change or deactivation revokes existing sessions so new permissions apply immediately.
  if (roleChanged || data.isActive === false) user.tokenVersion += 1;
  await user.save();

  // A deactivated/demoted agent's open tickets go back to the queue.
  if ((data.isActive === false || (roleChanged && user.role === ROLES.CUSTOMER))) {
    await Ticket.updateMany({ assignedTo: user._id, status: { $in: ACTIVE_STATUSES } }, { $set: { assignedTo: null } });
  }
  return user.toJSON();
}

export async function deleteUser(actor, id) {
  if (actor.id === id) throw ApiError.badRequest('You cannot delete your own account');
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (await Ticket.exists({ customer: user._id })) {
    throw ApiError.conflict('User has tickets - deactivate the account instead of deleting it');
  }
  await Ticket.updateMany({ assignedTo: user._id }, { $set: { assignedTo: null } });
  await user.deleteOne();
}
