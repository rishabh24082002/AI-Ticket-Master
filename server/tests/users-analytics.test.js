import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, auth, clearDb, createTicket, createUser, drain, startDb, stopDb } from './helpers.js';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('user management (admin only)', () => {
  it('non-admins are forbidden', async () => {
    const { token } = await createUser('agent');
    expect((await api().get('/api/users').set(auth(token))).status).toBe(403);
    expect((await api().post('/api/users').set(auth(token)).send({})).status).toBe(403);
  });

  it('admin can create, list (search/filter/paginate), update and delete users', async () => {
    const { token } = await createUser('admin');
    const created = await api()
      .post('/api/users')
      .set(auth(token))
      .send({ name: 'New Agent', email: 'new.agent@test.dev', password: 'Agent1234', role: 'agent' });
    expect(created.status).toBe(201);
    const id = created.body.data.user._id;

    const list = await api().get('/api/users?role=agent&search=new.agent').set(auth(token));
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.items[0].password).toBeUndefined();

    const upd = await api().patch(`/api/users/${id}`).set(auth(token)).send({ role: 'admin' });
    expect(upd.body.data.user.role).toBe('admin');

    expect((await api().delete(`/api/users/${id}`).set(auth(token))).status).toBe(200);
    expect((await api().get(`/api/users/${id}`).set(auth(token))).status).toBe(404);
  });

  it('admins cannot deactivate or demote themselves', async () => {
    const { token, user } = await createUser('admin');
    const res = await api().patch(`/api/users/${user._id}`).set(auth(token)).send({ isActive: false });
    expect(res.status).toBe(400);
  });

  it('deactivating a user immediately blocks their access token and returns their tickets to the queue', async () => {
    const { token: admin } = await createUser('admin');
    const agent = await createUser('agent');
    const customer = await createUser('customer');
    const t = await createTicket(customer.token);
    await api().post(`/api/tickets/${t._id}/assign`).set(auth(agent.token)).send({});

    await api().patch(`/api/users/${agent.user._id}`).set(auth(admin)).send({ isActive: false });
    expect((await api().get('/api/tickets').set(auth(agent.token))).status).toBe(401);
    const ticket = await api().get(`/api/tickets/${t._id}`).set(auth(admin));
    expect(ticket.body.data.ticket.assignedTo).toBeNull();
  });

  it('agents can list assignable staff with their workload', async () => {
    const agent = await createUser('agent');
    const res = await api().get('/api/users/agents').set(auth(agent.token));
    expect(res.status).toBe(200);
    expect(res.body.data.agents[0]).toHaveProperty('activeTickets');
  });
});

describe('GET /api/analytics/overview', () => {
  it('is admin only', async () => {
    const { token } = await createUser('agent');
    expect((await api().get('/api/analytics/overview').set(auth(token))).status).toBe(403);
  });

  it('returns KPIs, breakdowns, a gap-free trend and agent performance', async () => {
    const { token: admin } = await createUser('admin');
    const agent = await createUser('agent');
    const customer = await createUser('customer');
    const t1 = await createTicket(customer.token, {
      subject: 'Refund for duplicate charge',
      description: 'I was charged twice on my card.',
    });
    await createTicket(customer.token);
    await drain();
    await api().post(`/api/tickets/${t1._id}/assign`).set(auth(agent.token)).send({});
    await api()
      .post(`/api/tickets/${t1._id}/messages`)
      .set(auth(agent.token))
      .send({ body: 'Refund issued.' });
    await api().patch(`/api/tickets/${t1._id}`).set(auth(agent.token)).send({ status: 'resolved' });
    await api().post(`/api/tickets/${t1._id}/rating`).set(auth(customer.token)).send({ score: 4 });

    const res = await api().get('/api/analytics/overview?days=7').set(auth(admin));
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.kpis).toMatchObject({
      totalTickets: 2,
      activeTickets: 1,
      resolvedInRange: 1,
      csat: 4,
      ratingsCount: 1,
      resolutionSlaRate: 100,
    });
    expect(d.kpis.avgFirstResponseHours).not.toBeNull();
    expect(d.byCategory.billing).toBe(1);
    expect(d.trend).toHaveLength(8);
    expect(d.trend.at(-1).created).toBe(2);
    const perf = d.agentPerformance.find((a) => a.id === agent.user._id.toString());
    expect(perf).toMatchObject({ resolved: 1, activeTickets: 0, avgRating: 4 });
  });

  it('validates the days parameter', async () => {
    const { token } = await createUser('admin');
    expect((await api().get('/api/analytics/overview?days=0').set(auth(token))).status).toBe(400);
  });
});

describe('API hardening', () => {
  it('describes the API at the /api root', async () => {
    const res = await api().get('/api');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'SupportIQ API', health: '/api/health' });
  });

  it('returns JSON 404 for unknown routes', async () => {
    const res = await api().get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('returns 400 for malformed JSON bodies', async () => {
    const res = await api().post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Malformed JSON body');
  });

  it('rejects invalid ObjectIds', async () => {
    const { token } = await createUser('admin');
    expect((await api().get('/api/tickets/not-an-id').set(auth(token))).status).toBe(400);
  });

  it('sets security headers', async () => {
    const res = await api().get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
