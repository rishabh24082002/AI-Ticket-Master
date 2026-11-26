import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

/**
 * Two-token scheme:
 *  - Access token  (short-lived, ~15m): sent as `Authorization: Bearer`, kept in memory by the client.
 *  - Refresh token (long-lived, ~7d):  httpOnly cookie, unreadable by JS (XSS-safe), rotated on every use.
 *    It embeds the user's `tokenVersion`; bumping that version revokes every outstanding refresh token.
 */
const ISSUER = 'supportiq';

export const REFRESH_COOKIE = 'sid_refresh';

export function signAccessToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiresIn,
    issuer: ISSUER,
  });
}

export function signRefreshToken(user) {
  return jwt.sign({ sub: user._id.toString(), v: user.tokenVersion ?? 0 }, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn,
    issuer: ISSUER,
  });
}

export const verifyAccessToken = (token) => jwt.verify(token, config.jwt.accessSecret, { issuer: ISSUER });
export const verifyRefreshToken = (token) => jwt.verify(token, config.jwt.refreshSecret, { issuer: ISSUER });

export function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: '/api/auth', // cookie is only ever sent to the auth endpoints
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}
