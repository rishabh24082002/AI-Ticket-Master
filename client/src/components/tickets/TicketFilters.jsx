import { useEffect, useState } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Search, X } from 'lucide-react';
import {
  ACTIVE_PARAM,
  CATEGORIES,
  PRIORITIES,
  SENTIMENTS,
  SORT_OPTIONS,
  STATUSES,
} from '../../utils/constants';
import { useDebounce } from '../../hooks/useDebounce';
import { formatDate } from '../../utils/format';
import { Button } from '../ui/Button';

const selectCls =
  'h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 focus:border-brand-500 focus:outline-none';

const STATUS_OPTIONS = [{ value: ACTIVE_PARAM, label: 'Active (not resolved)' }, ...STATUSES];

export function FilterSelect({ label, value, onChange, options, allLabel = 'All' }) {
  const known = !value || options.some((o) => o.value === value);
  const allOptions = known
    ? options
    : [
        {
          value,
          label: value
            .split(',')
            .map((v) => options.find((o) => o.value === v)?.label ?? v)
            .join(' + '),
        },
        ...options,
      ];

  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <select
        className={selectCls}
        aria-label={label}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
      >
        <option value="">{allLabel}</option>
        {allOptions.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TicketFilters({ params, update, reset, activeFilterCount, isStaff }) {
  const [search, setSearch] = useState(params.search ?? '');
  const debounced = useDebounce(search);

  useEffect(() => {
    if ((params.search ?? '') !== debounced) update({ search: debounced || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setSearch(params.search ?? ''), [params.search]);

  return (
    <div className="space-y-3 border-b border-slate-100 p-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by keyword or ticket number (e.g. TKT-1024)"
          aria-label="Search tickets"
          className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-end">
        <FilterSelect
          label="Status"
          value={params.status}
          onChange={(v) => update({ status: v })}
          options={STATUS_OPTIONS}
        />
        <FilterSelect
          label="Priority"
          value={params.priority}
          onChange={(v) => update({ priority: v })}
          options={PRIORITIES}
        />
        <FilterSelect
          label="Category"
          value={params.category}
          onChange={(v) => update({ category: v })}
          options={CATEGORIES}
        />
        {isStaff && (
          <>
            <FilterSelect
              label="Assignment"
              value={params.assignedTo}
              onChange={(v) => update({ assignedTo: v })}
              allLabel="Anyone"
              options={[
                { value: 'me', label: 'Assigned to me' },
                { value: 'unassigned', label: 'Unassigned' },
              ]}
            />
            <FilterSelect
              label="Sentiment (AI)"
              value={params.sentiment}
              onChange={(v) => update({ sentiment: v })}
              options={SENTIMENTS}
            />
          </>
        )}
        <FilterSelect
          label="SLA"
          value={params.overdue}
          onChange={(v) => update({ overdue: v })}
          allLabel="Any"
          options={[
            { value: 'true', label: 'Overdue' },
            { value: 'false', label: 'On track' },
          ]}
        />

        <div className="col-span-2 flex items-end gap-2 sm:col-span-1 lg:ml-auto">
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-xs font-medium text-slate-500">Sort by</span>
            <select
              className={selectCls}
              aria-label="Sort by"
              value={params.sortBy}
              onChange={(e) => update({ sortBy: e.target.value })}
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="secondary"
            size="icon"
            onClick={() => update({ order: params.order === 'desc' ? 'asc' : 'desc' })}
            aria-label={`Sort ${params.order === 'desc' ? 'descending' : 'ascending'} - click to toggle`}
            title={params.order === 'desc' ? 'Descending' : 'Ascending'}
          >
            {params.order === 'desc' ? (
              <ArrowDownWideNarrow className="h-4 w-4" />
            ) : (
              <ArrowUpNarrowWide className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          {params.from && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
              Created since {formatDate(params.from)}
              <button
                type="button"
                onClick={() => update({ from: undefined })}
                aria-label="Remove date filter"
                className="rounded-full hover:bg-brand-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
          >
            <X className="h-3.5 w-3.5" /> Clear {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''}
          </button>
        </div>
      )}
    </div>
  );
}
