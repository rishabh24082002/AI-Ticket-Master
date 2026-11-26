import { Router } from 'express';
import * as ctrl from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { ApiError } from '../utils/ApiError.js';
import { changePasswordSchema, loginSchema, registerSchema, updateProfileSchema } from '../validators/auth.schema.js';

const router = Router();

/**
 * CSRF defence-in-depth for the cookie-authenticated refresh endpoint: browsers can't send a
 * custom header cross-site without a CORS preflight, which our CORS whitelist rejects.
 */
const requireXhrHeader = (req, _res, next) => {
  if (req.get('x-requested-with') !== 'XMLHttpRequest') throw ApiError.forbidden('Missing X-Requested-With header');
  next();
};

router.post('/register', authLimiter, validate({ body: registerSchema }), ctrl.register);
router.post('/login', authLimiter, validate({ body: loginSchema }), ctrl.login);
router.post('/refresh', requireXhrHeader, ctrl.refresh);
router.post('/logout', authenticate, ctrl.logout);

router.get('/me', authenticate, ctrl.me);
router.patch('/me', authenticate, validate({ body: updateProfileSchema }), ctrl.updateProfile);
router.post('/change-password', authenticate, validate({ body: changePasswordSchema }), ctrl.changePassword);

export default router;
