import { Router } from 'express';
import * as ctrl from '../controllers/analytics.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { analyticsQuery } from '../validators/analytics.schema.js';
import { ROLES } from '../utils/constants.js';

const router = Router();

router.get(
  '/overview',
  authenticate,
  authorize(ROLES.ADMIN),
  validate({ query: analyticsQuery }),
  ctrl.overview,
);

export default router;
