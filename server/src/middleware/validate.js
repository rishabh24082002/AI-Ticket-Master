import { ApiError } from '../utils/ApiError.js';

/**
 * Validates and coerces `req.body`, `req.query` and `req.params` against Zod schemas.
 * Parsed (typed, stripped of unknown keys) values are exposed on `req.valid.{body,query,params}`;
 * controllers only ever read from `req.valid`, so unvalidated input can't leak into queries.
 *
 * usage: validate({ body: createTicketSchema, params: idParamSchema })
 */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = req.valid ?? {};
  const details = [];

  for (const part of ['params', 'query', 'body']) {
    const schema = schemas[part];
    if (!schema) continue;
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) {
      req.valid[part] = result.data;
    } else {
      for (const issue of result.error.issues) {
        details.push({ location: part, field: issue.path.join('.') || part, message: issue.message });
      }
    }
  }

  if (details.length) throw ApiError.badRequest('Validation failed', details);
  next();
};
