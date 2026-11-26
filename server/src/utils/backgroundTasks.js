import { logger } from './logger.js';

/**
 * Tracks fire-and-forget work (e.g. AI triage after a ticket is created) so that
 * graceful shutdown and tests can wait for it to finish via `drain()`.
 */
const pending = new Set();

export function runInBackground(label, fn) {
  const task = Promise.resolve()
    .then(fn)
    .catch((err) => logger.error(`Background task "${label}" failed:`, err))
    .finally(() => pending.delete(task));
  pending.add(task);
  return task;
}

export async function drain() {
  while (pending.size) await Promise.allSettled([...pending]);
}
