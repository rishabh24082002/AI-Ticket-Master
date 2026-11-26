/** Single source of truth for enums shared by models, validators and services. */

export const ROLES = Object.freeze({ ADMIN: 'admin', AGENT: 'agent', CUSTOMER: 'customer' });
export const ROLE_VALUES = Object.values(ROLES);

export const TICKET_STATUS = Object.freeze({
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  WAITING_ON_CUSTOMER: 'waiting_on_customer',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
});
export const STATUS_VALUES = Object.values(TICKET_STATUS);
/** Statuses that count as "still needing work" (backlog, workload, SLA tracking). */
export const ACTIVE_STATUSES = [TICKET_STATUS.OPEN, TICKET_STATUS.IN_PROGRESS, TICKET_STATUS.WAITING_ON_CUSTOMER];

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
/** Numeric weight so "sort by priority" orders urgent > high > medium > low, not alphabetically. */
export const PRIORITY_WEIGHT = { low: 1, medium: 2, high: 3, urgent: 4 };

export const CATEGORIES = ['billing', 'technical', 'account', 'feature_request', 'bug', 'general'];
export const SENTIMENTS = ['positive', 'neutral', 'negative', 'frustrated'];

/** SLA targets in hours, per priority. */
export const SLA_HOURS = {
  low: { firstResponse: 48, resolution: 120 },
  medium: { firstResponse: 24, resolution: 72 },
  high: { firstResponse: 8, resolution: 24 },
  urgent: { firstResponse: 1, resolution: 8 },
};

export const PAGINATION = { DEFAULT_LIMIT: 10, MAX_LIMIT: 100 };
