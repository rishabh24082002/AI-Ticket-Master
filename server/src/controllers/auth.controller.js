import * as authService from '../services/auth.service.js';
import { REFRESH_COOKIE, refreshCookieOptions } from '../services/token.service.js';
import { ok } from '../utils/respond.js';

/** Sets the httpOnly refresh cookie and returns only the access token in the body. */
const sendSession = (res, { user, accessToken, refreshToken }, status = 200, message) => {
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
  return ok(res, { user, accessToken }, { status, message });
};

export async function register(req, res) {
  const session = await authService.register(req.valid.body);
  sendSession(res, session, 201, 'Account created');
}

export async function login(req, res) {
  const session = await authService.login(req.valid.body);
  sendSession(res, session, 200, 'Logged in');
}

export async function refresh(req, res) {
  try {
    const session = await authService.refresh(req.cookies?.[REFRESH_COOKIE]);
    sendSession(res, session);
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions(), maxAge: undefined });
    throw err;
  }
}

export async function logout(req, res) {
  await authService.revokeSessions(req.user.id);
  res.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions(), maxAge: undefined });
  ok(res, null, { message: 'Logged out' });
}

export async function me(req, res) {
  ok(res, { user: { ...req.user, _id: req.user.id } });
}

export async function updateProfile(req, res) {
  const user = await authService.updateProfile(req.user.id, req.valid.body);
  ok(res, { user }, { message: 'Profile updated' });
}

export async function changePassword(req, res) {
  const session = await authService.changePassword(req.user.id, req.valid.body);
  sendSession(res, session, 200, 'Password changed');
}
