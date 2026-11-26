import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, auth, clearDb, createUser, startDb, stopDb } from './helpers.js';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const cookieValue = (setCookie) => setCookie?.find((c) => c.startsWith('sid_refresh='))?.split(';')[0];

describe('POST /api/auth/register', () => {
  it('creates a customer account, returns an access token and sets an httpOnly refresh cookie', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Jane Doe', email: 'JANE@Example.com', password: 'Secret123' });

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      name: 'Jane Doe',
      email: 'jane@example.com',
      role: 'customer',
    });
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.accessToken).toBeTypeOf('string');
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('sid_refresh='));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
  });

  it('ignores attempts to self-register as admin', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Mallory', email: 'm@example.com', password: 'Secret123', role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('customer');
  });

  it('rejects weak passwords and invalid emails with field-level details', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'J', email: 'nope', password: 'short' });
    expect(res.status).toBe(400);
    const fields = res.body.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('rejects duplicate emails with 409', async () => {
    const body = { name: 'Jane Doe', email: 'jane@example.com', password: 'Secret123' };
    await api().post('/api/auth/register').send(body);
    const res = await api().post('/api/auth/register').send(body);
    expect(res.status).toBe(409);
  });
});

describe('POST /api/auth/login', () => {
  it('returns the same generic error for unknown email and wrong password', async () => {
    const { user } = await createUser('customer');
    const wrongPw = await api().post('/api/auth/login').send({ email: user.email, password: 'Wrong1234' });
    const unknown = await api()
      .post('/api/auth/login')
      .send({ email: 'ghost@test.dev', password: 'Wrong1234' });
    expect(wrongPw.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrongPw.body.message).toBe(unknown.body.message);
  });

  it('blocks deactivated accounts', async () => {
    const { user, password } = await createUser('agent');
    user.isActive = false;
    await user.save();
    const res = await api().post('/api/auth/login').send({ email: user.email, password });
    expect(res.status).toBe(403);
  });

  it('is not vulnerable to NoSQL operator injection', async () => {
    await createUser('admin');
    const res = await api()
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
  });
});

describe('protected routes & tokens', () => {
  it('GET /me requires a valid bearer token', async () => {
    expect((await api().get('/api/auth/me')).status).toBe(401);
    expect((await api().get('/api/auth/me').set(auth('garbage'))).status).toBe(401);

    const { token, user } = await createUser('agent');
    const res = await api().get('/api/auth/me').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(user.email);
  });

  it('refresh rotates the session and requires the X-Requested-With header (CSRF guard)', async () => {
    const { cookie } = await createUser('customer');
    const c = cookieValue(cookie);

    const noHeader = await api().post('/api/auth/refresh').set('Cookie', c);
    expect(noHeader.status).toBe(403);

    const res = await api()
      .post('/api/auth/refresh')
      .set('Cookie', c)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTypeOf('string');
    expect(cookieValue(res.headers['set-cookie'])).toBeDefined();
  });

  it('logout revokes refresh tokens', async () => {
    const { token, cookie } = await createUser('customer');
    const c = cookieValue(cookie);
    expect((await api().post('/api/auth/logout').set(auth(token))).status).toBe(200);
    const res = await api()
      .post('/api/auth/refresh')
      .set('Cookie', c)
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(res.status).toBe(401);
  });

  it('change-password verifies the current password and revokes old sessions', async () => {
    const { token, cookie, password, user } = await createUser('customer');
    const bad = await api()
      .post('/api/auth/change-password')
      .set(auth(token))
      .send({ currentPassword: 'nope', newPassword: 'NewPass123' });
    expect(bad.status).toBe(400);

    const good = await api()
      .post('/api/auth/change-password')
      .set(auth(token))
      .send({ currentPassword: password, newPassword: 'NewPass123' });
    expect(good.status).toBe(200);

    const oldRefresh = await api()
      .post('/api/auth/refresh')
      .set('Cookie', cookieValue(cookie))
      .set('X-Requested-With', 'XMLHttpRequest');
    expect(oldRefresh.status).toBe(401);
    const relogin = await api().post('/api/auth/login').send({ email: user.email, password: 'NewPass123' });
    expect(relogin.status).toBe(200);
  });
});
