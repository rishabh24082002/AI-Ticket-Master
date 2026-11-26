import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

const saveToken = `const res = pm.response.json();
if (res.success && res.data && res.data.accessToken) {
  pm.collectionVariables.set('accessToken', res.data.accessToken);
  pm.collectionVariables.set('userId', res.data.user._id);
}
pm.test('status is 2xx', () => pm.response.to.be.success);`;

const test2xx = `pm.test('status is 2xx', () => pm.response.to.be.success);`;
const expectStatus = (code) => `pm.test('status is ${code}', () => pm.response.to.have.status(${code}));`;

const req = (
  name,
  method,
  url,
  { body, query, description, test = test2xx, noAuth = false, headers = [] } = {},
) => {
  const [pathPart] = url.split('?');
  const item = {
    name,
    event: [{ listen: 'test', script: { type: 'text/javascript', exec: test.split('\n') } }],
    request: {
      method,
      header: [...(body ? [{ key: 'Content-Type', value: 'application/json' }] : []), ...headers],
      url: {
        raw: `{{baseUrl}}${url}`,
        host: ['{{baseUrl}}'],
        path: pathPart.split('/').filter(Boolean),
        ...(query && { query: Object.entries(query).map(([key, value]) => ({ key, value: String(value) })) }),
      },
      ...(description && { description }),
    },
  };
  if (query)
    item.request.url.raw = `{{baseUrl}}${pathPart}?${Object.entries(query)
      .map(([k, v]) => `${k}=${v}`)
      .join('&')}`;
  if (body)
    item.request.body = {
      mode: 'raw',
      raw: JSON.stringify(body, null, 2),
      options: { raw: { language: 'json' } },
    };
  if (noAuth) item.request.auth = { type: 'noauth' };
  return item;
};

const loginAs = (label, emailVar, passwordVar) =>
  req(`Login as ${label}`, 'POST', '/auth/login', {
    body: { email: `{{${emailVar}}}`, password: `{{${passwordVar}}}` },
    test: saveToken,
    noAuth: true,
    description:
      `Logs in as the seeded ${label.toLowerCase()} account and stores the access token in {{accessToken}}. ` +
      'The refresh token is set as an httpOnly cookie (Postman keeps it automatically).',
  });

const collection = {
  info: {
    name: 'SupportIQ API',
    _postman_id: '6d1e1d1a-5c1b-4b8e-9d7a-0a6f2a1f9c01',
    description: [
      'AI-powered customer support platform API.\n\n**Quick start**\n1. Select the ',
      '*SupportIQ - Local* environment (or set `baseUrl`).\n2. Run *Auth → Login as ',
      'Admin / Agent / Customer* - the token is saved automatically.\n3. Run requests ',
      'in order inside each folder; IDs (`ticketId`, `newUserId`) are captured from ',
      'responses.\n\nAll responses use the envelope `{ success, message?, data }`; ',
      'errors return `{ success: false, message, details? }`.',
    ].join(''),
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }] },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:5000/api' },
    { key: 'accessToken', value: '' },
    { key: 'userId', value: '' },
    { key: 'ticketId', value: '' },
    { key: 'newUserId', value: '' },
    { key: 'adminEmail', value: 'admin@supportiq.dev' },
    { key: 'adminPassword', value: 'Admin@123' },
    { key: 'agentEmail', value: 'priya@supportiq.dev' },
    { key: 'agentPassword', value: 'Agent@123' },
    { key: 'customerEmail', value: 'john@example.com' },
    { key: 'customerPassword', value: 'Customer@123' },
  ],
  item: [
    {
      name: 'Health',
      item: [
        req('Health check', 'GET', '/health', {
          noAuth: true,
          description: 'Liveness + database connectivity.',
        }),
      ],
    },
    {
      name: 'Auth',
      item: [
        loginAs('Admin', 'adminEmail', 'adminPassword'),
        loginAs('Agent', 'agentEmail', 'agentPassword'),
        loginAs('Customer', 'customerEmail', 'customerPassword'),
        req('Register customer', 'POST', '/auth/register', {
          body: {
            name: 'Postman Tester',
            email: 'postman.{{$timestamp}}@example.com',
            password: 'Passw0rd!',
          },
          test: saveToken,
          noAuth: true,
          description:
            'Public sign-up always creates a **customer** (a `role` field is ignored). Password: 8+ chars with a letter and a number.',
        }),
        req('Current user (me)', 'GET', '/auth/me'),
        req('Update profile', 'PATCH', '/auth/me', { body: { name: 'Updated Name' } }),
        req('Refresh access token', 'POST', '/auth/refresh', {
          test: saveToken,
          noAuth: true,
          headers: [{ key: 'X-Requested-With', value: 'XMLHttpRequest' }],
          description:
            'Uses the httpOnly `sid_refresh` cookie from login and rotates it. Requires the `X-Requested-With: XMLHttpRequest` header (CSRF defence).',
        }),
        req('Change password', 'POST', '/auth/change-password', {
          body: { currentPassword: 'Passw0rd!', newPassword: 'NewPassw0rd!' },
          description: 'Revokes all other sessions. Run after *Register customer* (uses its password).',
          test: saveToken,
        }),
        req('Logout', 'POST', '/auth/logout', {
          description: 'Revokes all refresh tokens of the user and clears the cookie.',
        }),
      ],
    },
    {
      name: 'Tickets',
      description:
        'Row-level access: admins see all tickets, agents see their own + the unassigned queue, customers see only their own.',
      item: [
        loginAs('Customer', 'customerEmail', 'customerPassword'),
        req('Create ticket (customer)', 'POST', '/tickets', {
          body: {
            subject: 'Charged twice for my subscription',
            description:
              'My card was charged twice this month!! Please refund the duplicate payment immediately.',
            tags: ['billing', 'refund'],
          },
          test: `pm.test('status is 201', () => pm.response.to.have.status(201));
const t = pm.response.json().data.ticket;
pm.collectionVariables.set('ticketId', t._id);
pm.test('ticket number assigned', () => pm.expect(t.ticketNumber).to.match(/^TKT-\\d+$/));`,
          description:
            'Category/priority are optional - AI triage fills them in asynchronously (result pushed over Socket.IO as `ticket:updated`).',
        }),
        req('List my tickets (customer)', 'GET', '/tickets'),
        req('Ticket stats for current user', 'GET', '/tickets/stats'),
        req('Customer cannot change priority (403)', 'PATCH', '/tickets/{{ticketId}}', {
          body: { priority: 'low' },
          test: expectStatus(403),
        }),
        loginAs('Admin', 'adminEmail', 'adminPassword'),
        req('List tickets - search, filter, sort, paginate', 'GET', '/tickets', {
          query: {
            search: 'charged',
            status: 'open,in_progress',
            priority: 'high,urgent',
            sortBy: 'priority',
            order: 'desc',
            page: 1,
            limit: 10,
          },
          description: [
            'Query params: `search` (full-text, or ticket number like TKT-1001), `status`, ',
            '`priority`, `category`, `sentiment` (comma-separated lists), `assignedTo` (me | ',
            'unassigned | userId), `customer`, `overdue` (true|false), `from`/`to` (ISO ',
            'dates), `sortBy` (createdAt | updatedAt | lastActivityAt | priority | status | ',
            'ticketNumber | slaDue), `order` (asc|desc), `page`, `limit` (max 100).',
          ].join(''),
        }),
        req('List overdue tickets (SLA breached)', 'GET', '/tickets', {
          query: { overdue: true, sortBy: 'slaDue', order: 'asc' },
        }),
        req('Get ticket by id', 'GET', '/tickets/{{ticketId}}', {
          test: `${test2xx}
pm.test('staff see AI insights', () => pm.expect(pm.response.json().data.ticket.ai).to.be.an('object'));`,
        }),
        req('Auto-assign to least-loaded agent (admin)', 'POST', '/tickets/{{ticketId}}/assign', {
          body: { auto: true },
        }),
        req('Update status / priority / category (admin)', 'PATCH', '/tickets/{{ticketId}}', {
          body: { priority: 'urgent', status: 'in_progress', category: 'billing' },
          description:
            'Priority changes recompute SLA deadlines. Concurrent edits return 409 (optimistic concurrency).',
        }),
        req('Unassign ticket (admin)', 'POST', '/tickets/{{ticketId}}/assign', { body: { agentId: null } }),
        loginAs('Agent', 'agentEmail', 'agentPassword'),
        req('Agent queue - unassigned tickets', 'GET', '/tickets', {
          query: { assignedTo: 'unassigned', sortBy: 'slaDue', order: 'asc' },
        }),
        req('Claim ticket (agent)', 'POST', '/tickets/{{ticketId}}/assign', {
          body: {},
          description:
            'Agents can only claim unassigned tickets (or release their own with `agentId: null`).',
        }),
        req('Resolve ticket (agent)', 'PATCH', '/tickets/{{ticketId}}', { body: { status: 'resolved' } }),
        loginAs('Customer', 'customerEmail', 'customerPassword'),
        req('Rate resolved ticket (customer)', 'POST', '/tickets/{{ticketId}}/rating', {
          body: { score: 5, comment: 'Fast and friendly!' },
        }),
        req('Close ticket (customer)', 'PATCH', '/tickets/{{ticketId}}', { body: { status: 'closed' } }),
        req('Reopen ticket (customer)', 'PATCH', '/tickets/{{ticketId}}', { body: { status: 'open' } }),
      ],
    },
    {
      name: 'Messages',
      description:
        'Messages are also sent/received in real time over Socket.IO (`message:send` / `message:new`). Internal notes are never visible to customers.',
      item: [
        loginAs('Customer', 'customerEmail', 'customerPassword'),
        req('Send message (customer)', 'POST', '/tickets/{{ticketId}}/messages', {
          body: { body: 'Any update on my refund?' },
          test: expectStatus(201),
        }),
        loginAs('Admin', 'adminEmail', 'adminPassword'),
        req('Add internal note (staff)', 'POST', '/tickets/{{ticketId}}/messages', {
          body: { body: 'Checked Stripe - duplicate capture confirmed.', isInternal: true },
          test: expectStatus(201),
        }),
        req('Reply to customer (staff)', 'POST', '/tickets/{{ticketId}}/messages', {
          body: { body: 'Refund issued - you will see it in 3-5 days.' },
          test: expectStatus(201),
        }),
        req('List messages (cursor pagination)', 'GET', '/tickets/{{ticketId}}/messages', {
          query: { limit: 50 },
          description: 'Pass `before=<createdAt of oldest message>` to load older pages.',
        }),
      ],
    },
    {
      name: 'AI',
      description:
        'Uses Claude when ANTHROPIC_API_KEY is configured, otherwise the built-in heuristic engine. Staff only; rate limited.',
      item: [
        loginAs('Admin', 'adminEmail', 'adminPassword'),
        req('AI provider status', 'GET', '/tickets/ai/status'),
        req(
          'Re-analyze ticket (summary, sentiment, suggestions)',
          'POST',
          '/tickets/{{ticketId}}/ai/analyze',
        ),
        req('Suggest reply', 'POST', '/tickets/{{ticketId}}/ai/suggest-reply'),
      ],
    },
    {
      name: 'Users (admin)',
      item: [
        loginAs('Admin', 'adminEmail', 'adminPassword'),
        req('List users (search, filter, paginate)', 'GET', '/users', {
          query: {
            role: 'agent',
            isActive: true,
            search: '',
            sortBy: 'name',
            order: 'asc',
            page: 1,
            limit: 10,
          },
        }),
        req('Assignable agents with workload', 'GET', '/users/agents'),
        req('Create agent', 'POST', '/users', {
          body: {
            name: 'New Agent',
            email: 'agent.{{$timestamp}}@supportiq.dev',
            password: 'Agent1234',
            role: 'agent',
          },
          test: `pm.test('status is 201', () => pm.response.to.have.status(201));
pm.collectionVariables.set('newUserId', pm.response.json().data.user._id);`,
        }),
        req('Get user', 'GET', '/users/{{newUserId}}'),
        req('Update user role / deactivate', 'PATCH', '/users/{{newUserId}}', {
          body: { isActive: false },
          description: 'Deactivation revokes sessions and returns the agent’s active tickets to the queue.',
        }),
        req('Delete user', 'DELETE', '/users/{{newUserId}}'),
        loginAs('Customer', 'customerEmail', 'customerPassword'),
        req('Customer cannot list users (403)', 'GET', '/users', { test: expectStatus(403) }),
      ],
    },
    {
      name: 'Analytics (admin)',
      item: [
        loginAs('Admin', 'adminEmail', 'adminPassword'),
        req('Overview dashboard', 'GET', '/analytics/overview', {
          query: { days: 30 },
          description:
            'KPIs (backlog, SLA rates, first response & resolution times, CSAT), status/priority/category/sentiment breakdowns, daily trend and agent performance. `days`: 1-365.',
        }),
      ],
    },
    {
      name: 'Error handling examples',
      item: [
        req('Validation error (400)', 'POST', '/auth/register', {
          body: { name: 'A', email: 'not-an-email', password: '123' },
          noAuth: true,
          test: expectStatus(400),
        }),
        req('Unauthenticated (401)', 'GET', '/tickets', { noAuth: true, test: expectStatus(401) }),
        req('NoSQL injection attempt is rejected (400)', 'POST', '/auth/login', {
          body: { email: { $gt: '' }, password: { $gt: '' } },
          noAuth: true,
          test: expectStatus(400),
        }),
        req('Unknown route (404)', 'GET', '/does-not-exist', { noAuth: true, test: expectStatus(404) }),
      ],
    },
  ],
};

const env = (name, baseUrl) => ({
  id: `supportiq-${name.toLowerCase()}`,
  name: `SupportIQ - ${name}`,
  values: [{ key: 'baseUrl', value: baseUrl, type: 'default', enabled: true }],
  _postman_variable_scope: 'environment',
});

fs.writeFileSync(
  path.join(here, 'SupportIQ.postman_collection.json'),
  `${JSON.stringify(collection, null, 2)}\n`,
);
fs.writeFileSync(
  path.join(here, 'SupportIQ.local.postman_environment.json'),
  `${JSON.stringify(env('Local', 'http://localhost:5000/api'), null, 2)}\n`,
);
fs.writeFileSync(
  path.join(here, 'SupportIQ.production.postman_environment.json'),
  `${JSON.stringify(env('Production', 'https://supportiq-api-2ddf.onrender.com/api'), null, 2)}\n`,
);
console.log('Postman collection + environments written to', here);
