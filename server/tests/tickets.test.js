import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Ticket } from '../src/models/Ticket.js';
import { api, auth, clearDb, createTicket, createUser, drain, startDb, stopDb } from './helpers.js';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('ticket creation & AI triage', () => {
  it('only customers can create tickets; ticket numbers are sequential', async () => {
    const { token: agent } = await createUser('agent');
    const denied = await api()
      .post('/api/tickets')
      .set(auth(agent))
      .send({ subject: 'Hello there', description: 'Some long description here' });
    expect(denied.status).toBe(403);

    const { token } = await createUser('customer');
    const a = await createTicket(token);
    const b = await createTicket(token);
    expect(a.ticketNumber).toMatch(/^TKT-\d+$/);
    expect(Number(b.ticketNumber.slice(4))).toBe(Number(a.ticketNumber.slice(4)) + 1);
    expect(a.status).toBe('open');
    expect(a.sla.resolutionDue).toBeDefined();
  });

  it('runs AI triage in the background: sets category, escalates priority, records history', async () => {
    const { token } = await createUser('customer');
    const t = await createTicket(token, {
      subject: 'Charged twice - URGENT refund',
      description: 'I was charged twice for my subscription!! This is unacceptable, refund immediately.',
    });
    await drain();

    const doc = await Ticket.findById(t._id).lean();
    expect(doc.ai.status).toBe('completed');
    expect(doc.ai.provider).toBe('heuristic');
    expect(doc.category).toBe('billing');
    expect(doc.priority).toBe('urgent');
    expect(doc.ai.sentiment).toBe('frustrated');
    expect(doc.history.some((h) => h.note === 'AI triage')).toBe(true);
  });

  it('never downgrades a priority chosen by the customer', async () => {
    const { token } = await createUser('customer');
    const t = await createTicket(token, {
      subject: 'How do I export data?',
      description: 'Just a question about how to export.',
      priority: 'high',
    });
    await drain();
    expect((await Ticket.findById(t._id)).priority).toBe('high');
  });

  it('hides AI analysis from customers but shows it to staff', async () => {
    const { token: customer } = await createUser('customer');
    const { token: admin } = await createUser('admin');
    const t = await createTicket(customer);
    await drain();
    expect(
      (await api().get(`/api/tickets/${t._id}`).set(auth(customer))).body.data.ticket.ai,
    ).toBeUndefined();
    expect((await api().get(`/api/tickets/${t._id}`).set(auth(admin))).body.data.ticket.ai.status).toBe(
      'completed',
    );
  });
});

describe('listing: RBAC scope, search, filters, sorting, pagination', () => {
  let c1, c2, agentA, agentB, admin;

  beforeEach(async () => {
    [c1, c2, agentA, agentB, admin] = await Promise.all([
      createUser('customer'),
      createUser('customer'),
      createUser('agent'),
      createUser('agent'),
      createUser('admin'),
    ]);
    await createTicket(c1.token, {
      subject: 'Invoice is missing VAT number',
      description: 'Our invoice has no VAT number on it.',
      priority: 'low',
    });
    await createTicket(c1.token, {
      subject: 'Production outage on API',
      description: 'All API calls fail since this morning.',
      priority: 'urgent',
    });
    const t3 = await createTicket(c2.token, {
      subject: 'Password reset email never arrives',
      description: 'I requested a reset several times.',
      priority: 'medium',
    });
    await drain();
    await Ticket.updateOne({ _id: t3._id }, { assignedTo: agentB.user._id, status: 'in_progress' });
  });

  it('customers only see their own tickets', async () => {
    const res = await api().get('/api/tickets').set(auth(c1.token));
    expect(res.status).toBe(200);
    expect(res.body.data.pagination.total).toBe(2);
  });

  it("agents see the unassigned queue plus their own tickets, not other agents' tickets", async () => {
    const a = await api().get('/api/tickets').set(auth(agentA.token));
    expect(a.body.data.pagination.total).toBe(2);
    const b = await api().get('/api/tickets').set(auth(agentB.token));
    expect(b.body.data.pagination.total).toBe(3);
    const mine = await api().get('/api/tickets?assignedTo=me').set(auth(agentB.token));
    expect(mine.body.data.pagination.total).toBe(1);
  });

  it('admins see everything and can sort by semantic priority', async () => {
    const res = await api().get('/api/tickets?sortBy=priority&order=desc').set(auth(admin.token));
    expect(res.body.data.items.map((t) => t.priority)).toEqual(['urgent', 'medium', 'low']);
    const asc = await api().get('/api/tickets?sortBy=priority&order=asc').set(auth(admin.token));
    expect(asc.body.data.items[0].priority).toBe('low');
  });

  it('filters by multiple statuses / priorities and paginates', async () => {
    const res = await api()
      .get('/api/tickets?status=open&priority=low,urgent&limit=1&page=2')
      .set(auth(admin.token));
    expect(res.body.data.pagination).toMatchObject({
      total: 2,
      page: 2,
      totalPages: 2,
      hasNextPage: false,
      hasPrevPage: true,
    });
    expect(res.body.data.items).toHaveLength(1);
  });

  it('full-text search and ticket-number search', async () => {
    const text = await api().get('/api/tickets?search=invoice').set(auth(admin.token));
    expect(text.body.data.items.map((t) => t.subject)).toEqual(['Invoice is missing VAT number']);

    const [first] = (await api().get('/api/tickets?sortBy=ticketNumber&order=asc').set(auth(admin.token)))
      .body.data.items;
    const byNumber = await api()
      .get(`/api/tickets?search=${first.ticketNumber.toLowerCase()}`)
      .set(auth(admin.token));
    expect(byNumber.body.data.items).toHaveLength(1);
    expect(byNumber.body.data.items[0].ticketNumber).toBe(first.ticketNumber);
  });

  it('rejects invalid query parameters', async () => {
    const res = await api().get('/api/tickets?status=banana&limit=1000').set(auth(admin.token));
    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field.split('.')[0])).toEqual(
      expect.arrayContaining(['status', 'limit']),
    );
  });

  it("returns 404 (not 403) for another customer's ticket to avoid leaking its existence", async () => {
    const [other] = (await api().get('/api/tickets').set(auth(c2.token))).body.data.items;
    const res = await api().get(`/api/tickets/${other._id}`).set(auth(c1.token));
    expect(res.status).toBe(404);
  });
});

describe('updates, assignment and priority management', () => {
  it('customers can close/reopen but cannot change priority', async () => {
    const { token } = await createUser('customer');
    const t = await createTicket(token);
    expect(
      (await api().patch(`/api/tickets/${t._id}`).set(auth(token)).send({ priority: 'urgent' })).status,
    ).toBe(403);
    expect(
      (await api().patch(`/api/tickets/${t._id}`).set(auth(token)).send({ status: 'in_progress' })).status,
    ).toBe(403);
    const closed = await api().patch(`/api/tickets/${t._id}`).set(auth(token)).send({ status: 'closed' });
    expect(closed.body.data.ticket.status).toBe('closed');
    expect(closed.body.data.ticket.closedAt).toBeDefined();
    const reopened = await api().patch(`/api/tickets/${t._id}`).set(auth(token)).send({ status: 'open' });
    expect(reopened.body.data.ticket.status).toBe('open');
  });

  it('agents must claim a ticket before updating it; claiming moves it to in_progress', async () => {
    const { token: customer } = await createUser('customer');
    const { token: agent, user } = await createUser('agent');
    const t = await createTicket(customer);
    await drain();

    expect(
      (await api().patch(`/api/tickets/${t._id}`).set(auth(agent)).send({ priority: 'high' })).status,
    ).toBe(403);

    const claim = await api().post(`/api/tickets/${t._id}/assign`).set(auth(agent)).send({});
    expect(claim.status).toBe(200);
    expect(claim.body.data.ticket.assignedTo._id).toBe(user._id.toString());
    expect(claim.body.data.ticket.status).toBe('in_progress');

    const upd = await api().patch(`/api/tickets/${t._id}`).set(auth(agent)).send({ priority: 'urgent' });
    expect(upd.body.data.ticket.priority).toBe('urgent');
    expect(new Date(upd.body.data.ticket.sla.resolutionDue) - new Date(upd.body.data.ticket.createdAt)).toBe(
      8 * 3600_000,
    );
  });

  it('an agent cannot take a ticket already assigned to someone else', async () => {
    const { token: customer } = await createUser('customer');
    const { token: a } = await createUser('agent');
    const { token: b } = await createUser('agent');
    const t = await createTicket(customer);
    await api().post(`/api/tickets/${t._id}/assign`).set(auth(a)).send({});
    expect((await api().post(`/api/tickets/${t._id}/assign`).set(auth(b)).send({})).status).toBe(404);
  });

  it('admin auto-assign picks the least-loaded active agent', async () => {
    const { token: customer } = await createUser('customer');
    const { token: admin } = await createUser('admin');
    const busy = await createUser('agent');
    const free = await createUser('agent');
    await createUser('agent', { isActive: false }).catch(() => {});

    const t1 = await createTicket(customer);
    await api().post(`/api/tickets/${t1._id}/assign`).set(auth(busy.token)).send({});

    const t2 = await createTicket(customer);
    const res = await api().post(`/api/tickets/${t2._id}/assign`).set(auth(admin)).send({ auto: true });
    expect(res.body.data.ticket.assignedTo._id).toBe(free.user._id.toString());
  });

  it('admin can assign to a specific agent but not to a customer', async () => {
    const { token: customer, user: cust } = await createUser('customer');
    const { token: admin } = await createUser('admin');
    const agent = await createUser('agent');
    const t = await createTicket(customer);
    expect(
      (
        await api()
          .post(`/api/tickets/${t._id}/assign`)
          .set(auth(admin))
          .send({ agentId: cust._id.toString() })
      ).status,
    ).toBe(400);
    const ok = await api()
      .post(`/api/tickets/${t._id}/assign`)
      .set(auth(admin))
      .send({ agentId: agent.user._id.toString() });
    expect(ok.body.data.ticket.assignedTo.name).toBe(agent.user.name);
    const unassign = await api()
      .post(`/api/tickets/${t._id}/assign`)
      .set(auth(admin))
      .send({ agentId: null });
    expect(unassign.body.data.ticket.assignedTo).toBeNull();
  });

  it('detects concurrent edits with optimistic concurrency (409)', async () => {
    const { token: customer } = await createUser('customer');
    const t = await createTicket(customer);
    await drain();
    const a = await Ticket.findById(t._id);
    const b = await Ticket.findById(t._id);
    a.status = 'in_progress';
    await a.save();
    b.status = 'closed';
    await expect(b.save()).rejects.toThrow(/version/i);
  });

  it('only admins can delete tickets', async () => {
    const { token: customer } = await createUser('customer');
    const { token: admin } = await createUser('admin');
    const t = await createTicket(customer);
    expect((await api().delete(`/api/tickets/${t._id}`).set(auth(customer))).status).toBe(403);
    expect((await api().delete(`/api/tickets/${t._id}`).set(auth(admin))).status).toBe(200);
    expect(await Ticket.findById(t._id)).toBeNull();
  });
});

describe('conversation', () => {
  it('internal notes are hidden from customers; staff replies drive status & first response time', async () => {
    const { token: customer } = await createUser('customer');
    const { token: agent } = await createUser('agent');
    const t = await createTicket(customer);
    await drain();

    await api()
      .post(`/api/tickets/${t._id}/messages`)
      .set(auth(agent))
      .send({ body: 'Checked logs, looks like deploy issue', isInternal: true });
    const reply = await api()
      .post(`/api/tickets/${t._id}/messages`)
      .set(auth(agent))
      .send({ body: 'We are on it!' });
    expect(reply.status).toBe(201);

    const after = await Ticket.findById(t._id);
    expect(after.status).toBe('waiting_on_customer');
    expect(after.firstResponseAt).toBeDefined();
    expect(after.messageCount).toBe(2);
    expect(after.assignedTo).not.toBeNull();

    const customerView = await api().get(`/api/tickets/${t._id}/messages`).set(auth(customer));
    expect(customerView.body.data.messages.map((m) => m.body)).toEqual(['We are on it!']);
    const staffView = await api().get(`/api/tickets/${t._id}/messages`).set(auth(agent));
    expect(staffView.body.data.messages).toHaveLength(2);

    await api()
      .post(`/api/tickets/${t._id}/messages`)
      .set(auth(customer))
      .send({ body: 'Thanks, here are details' });
    expect((await Ticket.findById(t._id)).status).toBe('in_progress');
  });

  it('customers cannot post internal notes and nobody can post on closed tickets', async () => {
    const { token: customer } = await createUser('customer');
    const t = await createTicket(customer);
    expect(
      (
        await api()
          .post(`/api/tickets/${t._id}/messages`)
          .set(auth(customer))
          .send({ body: 'x', isInternal: true })
      ).status,
    ).toBe(403);
    await api().patch(`/api/tickets/${t._id}`).set(auth(customer)).send({ status: 'closed' });
    expect(
      (await api().post(`/api/tickets/${t._id}/messages`).set(auth(customer)).send({ body: 'hello?' }))
        .status,
    ).toBe(409);
  });

  it('supports cursor pagination of messages', async () => {
    const { token: customer } = await createUser('customer');
    const t = await createTicket(customer);
    for (let i = 0; i < 5; i += 1) {
      await api()
        .post(`/api/tickets/${t._id}/messages`)
        .set(auth(customer))
        .send({ body: `msg ${i}` });
    }
    const page1 = await api().get(`/api/tickets/${t._id}/messages?limit=3`).set(auth(customer));
    expect(page1.body.data.messages.map((m) => m.body)).toEqual(['msg 2', 'msg 3', 'msg 4']);
    expect(page1.body.data.hasMore).toBe(true);
    const page2 = await api()
      .get(`/api/tickets/${t._id}/messages?limit=3&before=${page1.body.data.messages[0].createdAt}`)
      .set(auth(customer));
    expect(page2.body.data.messages.map((m) => m.body)).toEqual(['msg 0', 'msg 1']);
    expect(page2.body.data.hasMore).toBe(false);
  });
});

describe('rating & AI assistance', () => {
  it('only resolved tickets can be rated, only by their owner', async () => {
    const { token: customer } = await createUser('customer');
    const { token: admin } = await createUser('admin');
    const t = await createTicket(customer);
    expect(
      (await api().post(`/api/tickets/${t._id}/rating`).set(auth(customer)).send({ score: 5 })).status,
    ).toBe(400);
    await api().patch(`/api/tickets/${t._id}`).set(auth(admin)).send({ status: 'resolved' });
    const res = await api()
      .post(`/api/tickets/${t._id}/rating`)
      .set(auth(customer))
      .send({ score: 5, comment: 'Great!' });
    expect(res.status).toBe(200);
    expect(res.body.data.ticket.rating.score).toBe(5);
    expect(
      (await api().post(`/api/tickets/${t._id}/rating`).set(auth(customer)).send({ score: 9 })).status,
    ).toBe(400);
  });

  it('staff get AI reply suggestions and re-analysis; customers do not', async () => {
    const { token: customer } = await createUser('customer');
    const { token: agent } = await createUser('agent');
    const t = await createTicket(customer);
    await drain();

    expect((await api().post(`/api/tickets/${t._id}/ai/suggest-reply`).set(auth(customer))).status).toBe(403);
    const s = await api().post(`/api/tickets/${t._id}/ai/suggest-reply`).set(auth(agent));
    expect(s.status).toBe(200);
    expect(s.body.data.reply).toContain(t.subject);

    const r = await api().post(`/api/tickets/${t._id}/ai/analyze`).set(auth(agent));
    expect(r.body.data.ticket.ai.status).toBe('completed');
  });
});

describe('dashboard counters match the list their card links to', () => {
  const ACTIVE = 'open,in_progress,waiting_on_customer';
  const total = async (token, query) =>
    (await api().get(`/api/tickets?${query}`).set(auth(token))).body.data.pagination.total;

  it('holds for customers, agents and admins across mixed statuses', async () => {
    const customer = await createUser('customer');
    const agent = await createUser('agent');
    const admin = await createUser('admin');

    const tickets = [];
    for (let i = 0; i < 6; i += 1)
      tickets.push(await createTicket(customer.token, { priority: ['low', 'high', 'urgent'][i % 3] }));
    await drain();
    await Ticket.updateOne({ _id: tickets[0]._id }, { status: 'in_progress', assignedTo: agent.user._id });
    await Ticket.updateOne(
      { _id: tickets[1]._id },
      { status: 'waiting_on_customer', assignedTo: agent.user._id },
    );
    await Ticket.updateOne({ _id: tickets[2]._id }, { status: 'resolved', assignedTo: agent.user._id });
    await Ticket.updateOne({ _id: tickets[3]._id }, { status: 'closed' });

    const stats = async (token) => (await api().get('/api/tickets/stats').set(auth(token))).body.data;

    const c = await stats(customer.token);
    expect(c.active).toBe(4);
    expect(await total(customer.token, `status=${ACTIVE}`)).toBe(c.active);
    expect(await total(customer.token, 'status=waiting_on_customer')).toBe(c.byStatus.waiting_on_customer);

    const a = await stats(agent.token);
    expect(await total(agent.token, `assignedTo=me&status=${ACTIVE}`)).toBe(a.assignedToMe);
    expect(await total(agent.token, `assignedTo=unassigned&status=${ACTIVE}`)).toBe(a.unassigned);
    expect(await total(agent.token, `priority=urgent,high&status=${ACTIVE}`)).toBe(
      (a.byPriority.urgent ?? 0) + (a.byPriority.high ?? 0),
    );
    expect(await total(agent.token, 'overdue=true')).toBe(a.overdue);

    const ad = await stats(admin.token);
    expect(await total(admin.token, `status=${ACTIVE}`)).toBe(ad.active);
    expect(await total(admin.token, `assignedTo=unassigned&status=${ACTIVE}`)).toBe(ad.unassigned);
    expect(await total(admin.token, `priority=urgent&status=${ACTIVE}`)).toBe(ad.byPriority.urgent ?? 0);
  });
});

describe('GET /api/tickets/stats', () => {
  it('returns counts scoped to the caller', async () => {
    const c1 = await createUser('customer');
    const c2 = await createUser('customer');
    await createTicket(c1.token);
    await createTicket(c2.token);
    const res = await api().get('/api/tickets/stats').set(auth(c1.token));
    expect(res.body.data).toMatchObject({ total: 1, active: 1 });
  });
});
