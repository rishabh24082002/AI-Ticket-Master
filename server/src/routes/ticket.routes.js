import { Router } from 'express';
import * as ctrl from '../controllers/ticket.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { idParam } from '../validators/common.js';
import {
  assignTicketSchema,
  createMessageSchema,
  createTicketSchema,
  listMessagesQuery,
  listTicketsQuery,
  rateTicketSchema,
  updateTicketSchema,
} from '../validators/ticket.schema.js';
import { ROLES } from '../utils/constants.js';

const { ADMIN, AGENT, CUSTOMER } = ROLES;
const staff = authorize(ADMIN, AGENT);

const router = Router();
router.use(authenticate);

// Collection
router.get('/', validate({ query: listTicketsQuery }), ctrl.list);
router.post('/', authorize(CUSTOMER), validate({ body: createTicketSchema }), ctrl.create);
router.get('/stats', ctrl.stats);
router.get('/ai/status', staff, ctrl.aiInfo);

// Single ticket (row-level access is enforced in the service layer)
router.get('/:id', validate({ params: idParam }), ctrl.getOne);
router.patch('/:id', validate({ params: idParam, body: updateTicketSchema }), ctrl.update);
router.delete('/:id', authorize(ADMIN), validate({ params: idParam }), ctrl.remove);
router.post('/:id/assign', staff, validate({ params: idParam, body: assignTicketSchema }), ctrl.assign);
router.post('/:id/rating', authorize(CUSTOMER), validate({ params: idParam, body: rateTicketSchema }), ctrl.rate);

// Conversation
router.get('/:id/messages', validate({ params: idParam, query: listMessagesQuery }), ctrl.listMessages);
router.post('/:id/messages', validate({ params: idParam, body: createMessageSchema }), ctrl.createMessage);

// AI assistance (staff only)
router.post('/:id/ai/analyze', staff, aiLimiter, validate({ params: idParam }), ctrl.reanalyze);
router.post('/:id/ai/suggest-reply', staff, aiLimiter, validate({ params: idParam }), ctrl.suggestReply);

export default router;
