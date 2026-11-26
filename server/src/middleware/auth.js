import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../services/token.service.js';

/**
 * Resolves the user from a Bearer access token.
 * The user is re-loaded from the DB so deactivated accounts and role changes take effect immediately,
 * instead of waiting for the token to expire.
 */
export async function authenticate(req, _res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw new ApiError(401, 'Access token expired');
    throw ApiError.unauthorized('Invalid access token');
  }

  const user = await User.findById(payload.sub).select('name email role isActive').lean();
  if (!user || !user.isActive) throw ApiError.unauthorized('Account not found or deactivated');

  req.user = { ...user, id: user._id.toString() };
  next();
}

/** Role-based access control: `authorize('admin', 'agent')`. Must run after `authenticate`. */
export const authorize =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) throw ApiError.unauthorized();
    if (!roles.includes(req.user.role)) throw ApiError.forbidden();
    next();
  };
