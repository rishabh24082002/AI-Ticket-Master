import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';

const handler = (_req, res, _next, options) =>
  res.status(options.statusCode).json({ success: false, message: options.message });

export const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.max,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: 'Too many requests, please try again later.',
  handler,
  skip: () => config.isTest,
});

export const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.authMax,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: 'Too many authentication attempts, please try again in a few minutes.',
  handler,
  skip: () => config.isTest,
});

export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: 'Too many AI requests, please wait a minute.',
  handler,
  skip: () => config.isTest,
});
