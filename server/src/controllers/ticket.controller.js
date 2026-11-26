import * as ticketService from '../services/ticket.service.js';
import * as messageService from '../services/message.service.js';
import { aiStatus } from '../services/ai/index.js';
import { ok } from '../utils/respond.js';

export async function create(req, res) {
  const ticket = await ticketService.createTicket(req.user, req.valid.body);
  ok(res, { ticket }, { status: 201, message: 'Ticket created' });
}

export async function list(req, res) {
  ok(res, await ticketService.listTickets(req.user, req.valid.query));
}

export async function stats(req, res) {
  ok(res, await ticketService.getTicketStats(req.user));
}

export async function getOne(req, res) {
  ok(res, { ticket: await ticketService.getTicket(req.user, req.valid.params.id) });
}

export async function update(req, res) {
  const ticket = await ticketService.updateTicket(req.user, req.valid.params.id, req.valid.body);
  ok(res, { ticket }, { message: 'Ticket updated' });
}

export async function assign(req, res) {
  const ticket = await ticketService.assignTicket(req.user, req.valid.params.id, req.valid.body);
  ok(res, { ticket }, { message: ticket.assignedTo ? 'Ticket assigned' : 'Ticket unassigned' });
}

export async function rate(req, res) {
  const ticket = await ticketService.rateTicket(req.user, req.valid.params.id, req.valid.body);
  ok(res, { ticket }, { message: 'Thanks for your feedback' });
}

export async function remove(req, res) {
  await ticketService.deleteTicket(req.user, req.valid.params.id);
  ok(res, null, { message: 'Ticket deleted' });
}

export async function listMessages(req, res) {
  ok(res, await messageService.listMessages(req.user, req.valid.params.id, req.valid.query));
}

export async function createMessage(req, res) {
  const message = await messageService.createMessage(req.user, req.valid.params.id, req.valid.body);
  ok(res, { message }, { status: 201 });
}

export async function reanalyze(req, res) {
  const ticket = await ticketService.reanalyzeTicket(req.user, req.valid.params.id);
  ok(res, { ticket }, { message: 'AI analysis refreshed' });
}

export async function suggestReply(req, res) {
  ok(res, await ticketService.suggestReplyForTicket(req.user, req.valid.params.id));
}

export async function aiInfo(_req, res) {
  ok(res, aiStatus());
}
