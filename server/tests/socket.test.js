import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { io as ioClient } from 'socket.io-client';
import { initSocket } from '../src/socket/index.js';
import { corsOptions } from '../src/app.js';
import { registerIO } from '../src/socket/emitter.js';
import { app, clearDb, createTicket, createUser, drain, startDb, stopDb } from './helpers.js';

let server;
let url;
const sockets = [];

const connect = (token) =>
  new Promise((resolve, reject) => {
    const s = ioClient(url, { auth: { token }, transports: ['websocket'], forceNew: true });
    sockets.push(s);
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });

const emit = (socket, event, payload) => new Promise((resolve) => socket.emit(event, payload, resolve));
const waitFor = (socket, event, ms = 3000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

beforeAll(async () => {
  await startDb();
  server = http.createServer(app);
  initSocket(server, corsOptions);
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  sockets.forEach((s) => s.close());
  registerIO(null);
  await new Promise((r) => server.close(r));
  await stopDb();
});

beforeEach(async () => {
  sockets.splice(0).forEach((s) => s.close());
  await clearDb();
});

describe('Socket.IO real-time layer', () => {
  it('rejects connections without a valid JWT', async () => {
    await expect(connect(undefined)).rejects.toThrow(/Authentication required/);
    await expect(connect('bad.token')).rejects.toThrow(/Invalid or expired token/);
  });

  it('only lets users join rooms of tickets they can access', async () => {
    const owner = await createUser('customer');
    const stranger = await createUser('customer');
    const t = await createTicket(owner.token);

    const s1 = await connect(owner.token);
    expect(await emit(s1, 'ticket:join', { ticketId: t._id })).toEqual({ ok: true });

    const s2 = await connect(stranger.token);
    expect(await emit(s2, 'ticket:join', { ticketId: t._id })).toMatchObject({ ok: false, status: 404 });
    expect(await emit(s2, 'ticket:join', { ticketId: 'nope' })).toMatchObject({ ok: false, status: 400 });
  });

  it('delivers messages in real time and keeps internal notes away from customers', async () => {
    const customer = await createUser('customer');
    const agent = await createUser('agent');
    const t = await createTicket(customer.token);
    await drain();

    const cs = await connect(customer.token);
    const as = await connect(agent.token);
    await emit(cs, 'ticket:join', { ticketId: t._id });
    await emit(as, 'ticket:join', { ticketId: t._id });

    const customerSeen = [];
    cs.on('message:new', ({ message }) => customerSeen.push(message.body));

    // internal note -> agent room only
    const noteForAgent = waitFor(as, 'message:new');
    const ackNote = await emit(as, 'message:send', { ticketId: t._id, body: 'internal: check logs', isInternal: true });
    expect(ackNote.ok).toBe(true);
    expect((await noteForAgent).message.body).toBe('internal: check logs');

    // public reply -> both, plus a notification to the customer
    const replyForCustomer = waitFor(cs, 'message:new');
    const notification = waitFor(cs, 'notification');
    await emit(as, 'message:send', { ticketId: t._id, body: 'Hi! Looking into it.' });
    expect((await replyForCustomer).message.body).toBe('Hi! Looking into it.');
    expect((await notification).type).toBe('new_message');

    expect(customerSeen).toEqual(['Hi! Looking into it.']);
  });

  it('relays typing indicators to other participants', async () => {
    const customer = await createUser('customer');
    const admin = await createUser('admin');
    const t = await createTicket(customer.token);
    const cs = await connect(customer.token);
    const ad = await connect(admin.token);
    await emit(cs, 'ticket:join', { ticketId: t._id });
    await emit(ad, 'ticket:join', { ticketId: t._id });

    const typing = waitFor(cs, 'typing');
    await emit(ad, 'typing', { ticketId: t._id, isTyping: true });
    expect(await typing).toMatchObject({ ticketId: t._id, isTyping: true });
  });

  it('pushes ticket events: admins get AI fields, customers get a sanitized copy', async () => {
    const customer = await createUser('customer');
    const admin = await createUser('admin');
    const cs = await connect(customer.token);
    const ad = await connect(admin.token);

    const adminCreated = waitFor(ad, 'ticket:created');
    const adminTriaged = new Promise((resolve) => {
      ad.on('ticket:updated', ({ ticket }) => ticket.ai?.status === 'completed' && resolve(ticket));
    });
    const customerUpdated = waitFor(cs, 'ticket:updated');

    await createTicket(customer.token, { subject: 'Charged twice refund', description: 'I was charged twice on my card' });
    expect((await adminCreated).ticket.subject).toBe('Charged twice refund');
    expect((await adminTriaged).ai.suggestedCategory).toBe('billing');
    expect((await customerUpdated).ticket.ai).toBeUndefined();
  });
});
