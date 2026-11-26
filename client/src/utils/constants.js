export const ROLES = { ADMIN: 'admin', AGENT: 'agent', CUSTOMER: 'customer' };

export const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'waiting_on_customer', label: 'Waiting on customer' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

export const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export const CATEGORIES = [
  { value: 'billing', label: 'Billing' },
  { value: 'technical', label: 'Technical' },
  { value: 'account', label: 'Account' },
  { value: 'bug', label: 'Bug' },
  { value: 'feature_request', label: 'Feature request' },
  { value: 'general', label: 'General' },
];

export const SENTIMENTS = [
  { value: 'positive', label: 'Positive' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'negative', label: 'Negative' },
  { value: 'frustrated', label: 'Frustrated' },
];

export const SORT_OPTIONS = [
  { value: 'createdAt', label: 'Created' },
  { value: 'lastActivityAt', label: 'Last activity' },
  { value: 'priority', label: 'Priority' },
  { value: 'slaDue', label: 'SLA due' },
  { value: 'status', label: 'Status' },
  { value: 'ticketNumber', label: 'Ticket #' },
];

export const ACTIVE_STATUSES = ['open', 'in_progress', 'waiting_on_customer'];
/** URL/query value for "not resolved or closed" - must match how the stats endpoint counts "active". */
export const ACTIVE_PARAM = ACTIVE_STATUSES.join(',');

const toMap = (list) => Object.fromEntries(list.map((o) => [o.value, o.label]));
export const LABELS = {
  status: toMap(STATUSES),
  priority: toMap(PRIORITIES),
  category: toMap(CATEGORIES),
  sentiment: toMap(SENTIMENTS),
};
