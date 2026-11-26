/**
 * NoSQL-injection guard: recursively removes keys that start with `$` or contain `.`
 * from request bodies and route params (e.g. `{ "email": { "$gt": "" } }`).
 * Query strings are additionally protected because every query is parsed by a strict Zod schema.
 *
 * (express-mongo-sanitize is not compatible with Express 5's read-only `req.query`, hence this.)
 */
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete value[key];
      } else {
        value[key] = clean(value[key]);
      }
    }
  }
  return value;
}

export function sanitizeInput(req, _res, next) {
  if (req.body) clean(req.body);
  if (req.params) clean(req.params);
  next();
}
