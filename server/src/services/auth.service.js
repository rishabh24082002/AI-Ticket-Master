import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { ROLES } from '../utils/constants.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from './token.service.js';

const issueTokens = (user) => ({
  accessToken: signAccessToken(user),
  refreshToken: signRefreshToken(user),
});

/** Public sign-up always creates a customer; staff accounts are created by admins. */
export async function register({ name, email, password }) {
  const exists = await User.exists({ email });
  if (exists) throw ApiError.conflict('An account with this email already exists');
  const user = await User.create({ name, email, password, role: ROLES.CUSTOMER });
  return { user: user.toJSON(), ...issueTokens(user) };
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+password +tokenVersion');
  // Same message for unknown email and wrong password -> no account enumeration.
  if (!user || !(await user.comparePassword(password))) throw ApiError.unauthorized('Invalid email or password');
  if (!user.isActive) throw ApiError.forbidden('This account has been deactivated');

  user.lastLoginAt = new Date();
  await user.save();
  return { user: user.toJSON(), ...issueTokens(user) };
}

/** Validates the refresh token and rotates it (a new refresh token is issued on every use). */
export async function refresh(refreshToken) {
  if (!refreshToken) throw ApiError.unauthorized('No refresh token');
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (err) {
    throw ApiError.unauthorized(err instanceof jwt.TokenExpiredError ? 'Session expired' : 'Invalid session');
  }

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.isActive) throw ApiError.unauthorized('Invalid session');
  if (user.tokenVersion !== payload.v) throw ApiError.unauthorized('Session has been revoked');

  return { user: user.toJSON(), ...issueTokens(user) };
}

/** Revokes every refresh token of the user (all devices). */
export async function revokeSessions(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+password +tokenVersion');
  if (!user || !(await user.comparePassword(currentPassword))) {
    throw ApiError.badRequest('Current password is incorrect');
  }
  user.password = newPassword;
  user.tokenVersion += 1; // sign out other sessions
  await user.save();
  return { user: user.toJSON(), ...issueTokens(user) };
}

export async function updateProfile(userId, { name }) {
  const user = await User.findByIdAndUpdate(userId, { name }, { returnDocument: 'after', runValidators: true });
  if (!user) throw ApiError.notFound('User not found');
  return user.toJSON();
}
