import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

const DEFAULTS = { page: 1, limit: 10, sortBy: 'createdAt', order: 'desc' };
const KEYS = ['search', 'status', 'priority', 'category', 'sentiment', 'assignedTo', 'overdue', 'from', 'sortBy', 'order', 'page', 'limit'];
const FILTER_KEYS = ['search', 'status', 'priority', 'category', 'sentiment', 'assignedTo', 'overdue', 'from'];

/**
 * Ticket list state lives in the URL (?status=open&sortBy=priority...) so views are
 * shareable, bookmarkable and survive refresh / back-button navigation.
 */
export function useTicketQueryParams() {
  const [searchParams, setSearchParams] = useSearchParams();

  const params = useMemo(() => {
    const p = { ...DEFAULTS };
    for (const key of KEYS) {
      const v = searchParams.get(key);
      if (v !== null && v !== '') p[key] = key === 'page' || key === 'limit' ? Number(v) || DEFAULTS[key] : v;
    }
    return p;
  }, [searchParams]);

  /** Patch params; any change other than page resets to page 1. */
  const update = useCallback(
    (patch) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === null || v === '' || v === DEFAULTS[k]) next.delete(k);
            else next.set(k, String(v));
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const reset = useCallback(() => setSearchParams({}, { replace: true }), [setSearchParams]);

  const activeFilterCount = FILTER_KEYS.filter((k) => params[k]).length;

  return { params, update, reset, activeFilterCount };
}
