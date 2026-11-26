import { logger } from './logger.js';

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
