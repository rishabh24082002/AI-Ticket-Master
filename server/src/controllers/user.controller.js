import * as userService from '../services/user.service.js';
import { ok } from '../utils/respond.js';

export async function list(req, res) {
  ok(res, await userService.listUsers(req.valid.query));
}

export async function agents(_req, res) {
  ok(res, { agents: await userService.listAssignableAgents() });
}

export async function create(req, res) {
  const user = await userService.createUser(req.valid.body);
  ok(res, { user }, { status: 201, message: 'User created' });
}

export async function getOne(req, res) {
  ok(res, { user: await userService.getUser(req.valid.params.id) });
}

export async function update(req, res) {
  const user = await userService.updateUser(req.user, req.valid.params.id, req.valid.body);
  ok(res, { user }, { message: 'User updated' });
}

export async function remove(req, res) {
  await userService.deleteUser(req.user, req.valid.params.id);
  ok(res, null, { message: 'User deleted' });
}
