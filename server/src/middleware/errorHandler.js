import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Translates every error into a consistent JSON envelope:
 *   { success: false, message, details?, stack? (dev only) }
 * Known library errors (Mongoose, JSON parse, duplicate keys) are mapped to proper 4xx codes.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let error = err;

  if (!(error instanceof ApiError)) {
    if (error instanceof mongoose.Error.ValidationError) {
      const details = Object.values(error.errors).map((e) => ({ field: e.path, message: e.message }));
      error = ApiError.badRequest('Validation failed', details);
    } else if (error instanceof mongoose.Error.VersionError) {
      error = new ApiError(409, 'This record was modified by someone else. Refresh and try again.');
    } else if (error instanceof mongoose.Error.CastError) {
      error = ApiError.badRequest(`Invalid value for ${error.path}`);
    } else if (error?.code === 11000) {
      const field = Object.keys(error.keyValue ?? {})[0] ?? 'field';
      error = ApiError.conflict(`A record with this ${field} already exists`);
    } else if (error?.type === 'entity.parse.failed') {
      error = ApiError.badRequest('Malformed JSON body');
    } else if (error?.type === 'entity.too.large') {
      error = new ApiError(413, 'Request body too large');
    } else {
      logger.error(`Unhandled error on ${req.method} ${req.originalUrl}:`, err);
      error = new ApiError(500, config.isProd ? 'Something went wrong' : err.message || 'Internal error');
    }
  }

  const body = { success: false, message: error.message };
  if (error.details) body.details = error.details;
  if (!config.isProd && error.statusCode >= 500 && err.stack) body.stack = err.stack;

  res.status(error.statusCode).json(body);
}
