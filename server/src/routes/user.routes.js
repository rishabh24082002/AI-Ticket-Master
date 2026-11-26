import { Router } from 'express';
import * as ctrl from '../controllers/user.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParam } from '../validators/common.js';
import { createUserSchema, listUsersQuery, updateUserSchema } from '../validators/user.schema.js';
import { ROLES } from '../utils/constants.js';

const router = Router();
router.use(authenticate);

// Agents need the assignable list too (to see who's available), so this is staff-wide.
router.get('/agents', authorize(ROLES.ADMIN, ROLES.AGENT), ctrl.agents);

router.use(authorize(ROLES.ADMIN));
router.get('/', validate({ query: listUsersQuery }), ctrl.list);
router.post('/', validate({ body: createUserSchema }), ctrl.create);
router.get('/:id', validate({ params: idParam }), ctrl.getOne);
router.patch('/:id', validate({ params: idParam, body: updateUserSchema }), ctrl.update);
router.delete('/:id', validate({ params: idParam }), ctrl.remove);

export default router;
