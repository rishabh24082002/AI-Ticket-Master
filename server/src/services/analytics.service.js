import { Ticket } from '../models/Ticket.js';
import { User } from '../models/User.js';
import { Message } from '../models/Message.js';
import { ACTIVE_STATUSES, CATEGORIES, PRIORITIES, ROLES, SENTIMENTS, STATUS_VALUES } from '../utils/constants.js';

const HOUR = 3600_000;
const round = (n, d = 1) => (n == null ? null : Number(n.toFixed(d)));
const toMap = (arr, keys) => {
  const out = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const { _id, count } of arr) if (_id != null) out[_id] = count;
  return out;
};

/** Generates every UTC day in the window so charts don't have gaps on quiet days. */
function dayRange(since, days) {
  const out = [];
  const start = Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), since.getUTCDate());
  for (let i = 0; i <= days; i += 1) out.push(new Date(start + i * 24 * HOUR).toISOString().slice(0, 10));
  return out;
}

const perDay = (field, match) => [
  { $match: match },
  { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: `$${field}` } }, count: { $sum: 1 } } },
];

/**
 * Admin dashboard metrics for the last `days` days.
 * Instead of one giant $facet over the whole collection, several small aggregations run
 * in parallel - each starts with a $match that can use an index (createdAt, resolvedAt, status...).
 */
export async function getOverview({ days }) {
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * HOUR);
  const active = { status: { $in: ACTIVE_STATUSES } };

  const [
    total,
    activeCount,
    unassigned,
    overdue,
    statusAgg,
    priorityAgg,
    windowAgg,
    resolvedAgg,
    createdTrend,
    resolvedTrend,
    agentAgg,
    agents,
    roleAgg,
    aiAssistedReplies,
  ] = await Promise.all([
    Ticket.estimatedDocumentCount(),
    Ticket.countDocuments(active),
    Ticket.countDocuments({ ...active, assignedTo: null }),
    Ticket.countDocuments({ ...active, 'sla.resolutionDue': { $lt: now } }),
    Ticket.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Ticket.aggregate([{ $match: active }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    Ticket.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $facet: {
          created: [{ $count: 'count' }],
          byCategory: [{ $group: { _id: '$category', count: { $sum: 1 } } }],
          bySentiment: [{ $group: { _id: '$ai.sentiment', count: { $sum: 1 } } }],
          byProvider: [{ $group: { _id: '$ai.provider', count: { $sum: 1 } } }],
          firstResponse: [
            { $match: { firstResponseAt: { $ne: null } } },
            {
              $group: {
                _id: null,
                avgMs: { $avg: { $subtract: ['$firstResponseAt', '$createdAt'] } },
                withinSla: { $sum: { $cond: [{ $lte: ['$firstResponseAt', '$sla.firstResponseDue'] }, 1, 0] } },
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]),
    Ticket.aggregate([
      { $match: { resolvedAt: { $gte: since } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          avgResolutionMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
          withinSla: { $sum: { $cond: [{ $lte: ['$resolvedAt', '$sla.resolutionDue'] }, 1, 0] } },
          avgRating: { $avg: '$rating.score' },
          ratings: { $sum: { $cond: [{ $gt: ['$rating.score', null] }, 1, 0] } },
        },
      },
    ]),
    Ticket.aggregate(perDay('createdAt', { createdAt: { $gte: since } })),
    Ticket.aggregate(perDay('resolvedAt', { resolvedAt: { $gte: since } })),
    Ticket.aggregate([
      { $match: { assignedTo: { $ne: null }, $or: [active, { resolvedAt: { $gte: since } }] } },
      {
        $group: {
          _id: '$assignedTo',
          active: { $sum: { $cond: [{ $in: ['$status', ACTIVE_STATUSES] }, 1, 0] } },
          resolved: { $sum: { $cond: [{ $gte: ['$resolvedAt', since] }, 1, 0] } },
          avgResolutionMs: {
            $avg: { $cond: [{ $gte: ['$resolvedAt', since] }, { $subtract: ['$resolvedAt', '$createdAt'] }, null] },
          },
          avgRating: { $avg: '$rating.score' },
          overdue: {
            $sum: {
              $cond: [{ $and: [{ $in: ['$status', ACTIVE_STATUSES] }, { $lt: ['$sla.resolutionDue', now] }] }, 1, 0],
            },
          },
        },
      },
    ]),
    User.find({ role: { $in: [ROLES.AGENT, ROLES.ADMIN] }, isActive: true }).select('name email role').lean(),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Message.countDocuments({ createdAt: { $gte: since }, aiAssisted: true }),
  ]);

  const w = windowAgg[0];
  const fr = w.firstResponse[0];
  const rs = resolvedAgg[0];

  const createdMap = Object.fromEntries(createdTrend.map((d) => [d._id, d.count]));
  const resolvedMap = Object.fromEntries(resolvedTrend.map((d) => [d._id, d.count]));
  const trend = dayRange(since, days).map((date) => ({
    date,
    created: createdMap[date] ?? 0,
    resolved: resolvedMap[date] ?? 0,
  }));

  const perfOf = new Map(agentAgg.map((a) => [a._id.toString(), a]));
  const agentPerformance = agents
    .map((a) => {
      const p = perfOf.get(a._id.toString());
      return {
        id: a._id.toString(),
        name: a.name,
        email: a.email,
        role: a.role,
        activeTickets: p?.active ?? 0,
        resolved: p?.resolved ?? 0,
        overdue: p?.overdue ?? 0,
        avgResolutionHours: round(p?.avgResolutionMs != null ? p.avgResolutionMs / HOUR : null),
        avgRating: round(p?.avgRating, 2),
      };
    })
    .filter((a) => a.role === ROLES.AGENT || a.activeTickets || a.resolved)
    .sort((a, b) => b.resolved - a.resolved || a.activeTickets - b.activeTickets);

  return {
    range: { days, since, until: now },
    kpis: {
      totalTickets: total,
      activeTickets: activeCount,
      unassignedTickets: unassigned,
      overdueTickets: overdue,
      createdInRange: w.created[0]?.count ?? 0,
      resolvedInRange: rs?.count ?? 0,
      avgFirstResponseHours: round(fr ? fr.avgMs / HOUR : null),
      avgResolutionHours: round(rs ? rs.avgResolutionMs / HOUR : null),
      firstResponseSlaRate: fr?.count ? round((fr.withinSla / fr.count) * 100) : null,
      resolutionSlaRate: rs?.count ? round((rs.withinSla / rs.count) * 100) : null,
      csat: round(rs?.avgRating, 2),
      ratingsCount: rs?.ratings ?? 0,
      aiAssistedReplies,
    },
    byStatus: toMap(statusAgg, STATUS_VALUES),
    byPriority: toMap(priorityAgg, PRIORITIES),
    byCategory: toMap(w.byCategory, CATEGORIES),
    bySentiment: toMap(w.bySentiment, SENTIMENTS),
    aiProviders: toMap(w.byProvider, ['claude', 'heuristic']),
    trend,
    agentPerformance,
    users: toMap(roleAgg, Object.values(ROLES)),
  };
}
