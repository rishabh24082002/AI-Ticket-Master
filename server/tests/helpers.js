import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { drain } from '../src/utils/backgroundTasks.js';

let mongod;

export async function startDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('supportiq-test'));
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes())); // text index for search tests
}

export async function stopDb() {
  await drain();
  await mongoose.disconnect();
  await mongod?.stop();
}

export async function clearDb() {
  await drain();
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

export const app = createApp();
export const api = () => request(app);

let counter = 0;
export async function createUser(role = 'customer', overrides = {}) {
  counter += 1;
  const password = 'Passw0rd!';
  const user = await User.create({
    name: `${role} ${counter}`,
    email: `${role}${counter}@test.dev`,
    password,
    role,
    ...overrides,
  });
  const res = await api().post('/api/auth/login').send({ email: user.email, password });
  return { user, token: res.body.data.accessToken, cookie: res.headers['set-cookie'], password };
}

export const auth = (token) => ({ Authorization: `Bearer ${token}` });

export async function createTicket(token, body = {}) {
  const res = await api()
    .post('/api/tickets')
    .set(auth(token))
    .send({ subject: 'Cannot export my report', description: 'Exporting a report to PDF does nothing at all.', ...body });
  if (res.status !== 201) throw new Error(`createTicket failed: ${JSON.stringify(res.body)}`);
  return res.body.data.ticket;
}

export { drain };
