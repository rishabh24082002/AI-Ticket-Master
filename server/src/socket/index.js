import { Server } from 'socket.io';
import { z } from 'zod';
import { User } from '../models/User.js';
import { verifyAccessToken } from '../services/token.service.js';
import { loadVisibleTicket } from '../services/ticket.service.js';
import { createMessage } from '../services/message.service.js';
import { isStaff } from '../services/ticket.policy.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { registerIO, rooms } from './emitter.js';
import { objectId } from '../validators/common.js';
import { createMessageSchema } from '../validators/ticket.schema.js';
import { ROLES } from '../utils/constants.js';

const joinSchema = z.object({ ticketId: objectId });
const sendSchema = createMessageSchema.extend({ ticketId: objectId });
const typingSchema = z.object({ ticketId: objectId, isTyping: z.boolean() });

/** userId -> number of open sockets (a user can have several tabs). */
const online = new Map();

const toAckError = (err) => ({
  ok: false,
  error: err instanceof ApiError ? err.message : 'Something went wrong',
  status: err instanceof ApiError ? err.statusCode : 500,
});

/** Wraps an event handler with payload validation + uniform acknowledgement. */
const handler = (schema, fn) => async (payload, ack) => {
  const reply = typeof ack === 'function' ? ack : () => {};
  const parsed = schema.safeParse(payload ?? {});
  if (!parsed.success) return reply({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid payload', status: 400 });
  try {
    reply({ ok: true, ...(await fn(parsed.data)) });
  } catch (err) {
    if (!(err instanceof ApiError)) logger.error('Socket handler error:', err);
    reply(toAckError(err));
  }
};

function onlineStaffIds() {
  return [...online.keys()];
}

export function initSocket(httpServer, corsOptions) {
  const io = new Server(httpServer, { cors: corsOptions, pingInterval: 25_000, pingTimeout: 20_000 });

  // Authenticate the handshake with the same JWT access token as the REST API.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub).select('name email role isActive').lean();
      if (!user?.isActive) return next(new Error('Account not found or deactivated'));
      socket.data.user = { ...user, id: user._id.toString() };
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    socket.join([rooms.user(user.id), rooms.role(user.role)]);

    if (isStaff(user)) {
      online.set(user.id, (online.get(user.id) ?? 0) + 1);
      io.to(rooms.role(ROLES.ADMIN)).emit('presence:update', { onlineStaff: onlineStaffIds() });
    }

    socket.on(
      'ticket:join',
      handler(joinSchema, async ({ ticketId }) => {
        await loadVisibleTicket(user, ticketId); // throws 404 if the user may not see it
        socket.join(rooms.ticket(ticketId));
        if (isStaff(user)) socket.join(rooms.ticketStaff(ticketId));
        return {};
      }),
    );

    socket.on(
      'ticket:leave',
      handler(joinSchema, async ({ ticketId }) => {
        socket.leave(rooms.ticket(ticketId));
        socket.leave(rooms.ticketStaff(ticketId));
        return {};
      }),
    );

    // Same service as POST /tickets/:id/messages - identical validation & permissions.
    socket.on(
      'message:send',
      handler(sendSchema, async ({ ticketId, ...body }) => ({ message: await createMessage(user, ticketId, body) })),
    );

    socket.on(
      'typing',
      handler(typingSchema, async ({ ticketId, isTyping }) => {
        // Only relay for rooms the socket actually joined (i.e. access was already verified).
        if (socket.rooms.has(rooms.ticket(ticketId))) {
          socket.to(rooms.ticket(ticketId)).emit('typing', { ticketId, user: { id: user.id, name: user.name }, isTyping });
        }
        return {};
      }),
    );

    socket.on('presence:get', (ack) => {
      if (typeof ack === 'function' && user.role === ROLES.ADMIN) ack({ ok: true, onlineStaff: onlineStaffIds() });
    });

    socket.on('disconnect', () => {
      if (!isStaff(user)) return;
      const n = (online.get(user.id) ?? 1) - 1;
      if (n <= 0) online.delete(user.id);
      else online.set(user.id, n);
      io.to(rooms.role(ROLES.ADMIN)).emit('presence:update', { onlineStaff: onlineStaffIds() });
    });
  });

  registerIO(io);
  return io;
}
