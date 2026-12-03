import { useCallback, useEffect, useState } from 'react';
import { PortalLayout } from '../components/PortalLayout';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import type { ComplaintRecord, RouteKey } from '../types';

interface ComplaintBoardPageProps {
  onNavigate: (route: RouteKey) => void;
}

interface BoardResponse {
  records: ComplaintRecord[];
  total: number;
  page: number;
  totalPages: number;
  categories: string[];
  audienceScope: string;
}

const DEFAULT_CATEGORIES = [
  'Campus Facilities',
  'Safety & Security',
  'Academic Spaces',
  'Sanitation & Utilities',
  'Parking & Access',
];

export function ComplaintBoardPage({ onNavigate }: ComplaintBoardPageProps) {
  const { user, handleAuthFailure } = useAuth();

  const [records, setRecords] = useState<ComplaintRecord[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [audienceScope, setAudienceScope] = useState('Campus Community');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [dateRange, setDateRange] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        category: activeCategory,
        search: debouncedSearch,
        dateRange,
        page: String(page),
        limit: '15',
      });
      const data = await apiFetch<BoardResponse>(`/api/complaints?${qs.toString()}`);
      setRecords(data.records);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      if (data.categories.length > 0) setCategories(data.categories);
      setAudienceScope(data.audienceScope);
    } catch (err) {
      const outcome = handleAuthFailure(err);
      if (outcome === 'expired') {
        onNavigate('sign-in');
        return;
      }
      if (outcome === 'unavailable') {
        onNavigate('unavailable');
        return;
      }
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to load complaint records.');
    } finally {
      setLoading(false);
    }
  }, [activeCategory, debouncedSearch, dateRange, page, handleAuthFailure, onNavigate]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setActiveCategory('all');
    setDateRange('all');
    setPage(1);
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <PortalLayout
      activeRoute="board"
      onNavigate={onNavigate}
      primaryHeaderAction={user ? 'raise-concern' : 'sign-in'}
    >
      <div className="max-w-6xl w-full mx-auto px-gutter-md md:px-page-margin py-8 md:py-12 flex flex-col gap-8">
        {/* Page Header & Visibility Scope */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-light-outline-variant pb-6">
          <div className="flex flex-col gap-2">
            <div className="inline-flex items-center gap-1.5 text-label-sm font-label text-light-secondary">
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                visibility
              </span>
              <span>Permitted Audience: {audienceScope}</span>
            </div>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
              Campus Complaint Board
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">
              Showing complaint records approved for your campus role. Restricted or unmoderated records are excluded.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-label text-label-sm text-light-on-surface-variant">Visible records:</span>
            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded bg-light-surface-container-high text-light-on-surface font-mono text-mono-sm tabular-nums">
              {total}
            </span>
          </div>
        </div>

        {/* Filter & Search Controls */}
        <section aria-label="Filter complaints" className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">Search records</span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined absolute left-3 text-light-outline text-title-md pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Keyword, building, or reference ID"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-3.5 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </div>
              </label>
            </div>

            <div className="md:col-span-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">Timeframe</span>
                <select
                  value={dateRange}
                  onChange={(e) => {
                    setDateRange(e.target.value as 'all' | 'today' | '7d' | '30d');
                    setPage(1);
                  }}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                >
                  <option value="all">All dates</option>
                  <option value="today">Last 24 hours</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>
              </label>
            </div>

            <div className="md:col-span-4 flex justify-start md:justify-end">
              <button
                type="button"
                onClick={() => onNavigate('submit')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap hover:bg-light-primary-container transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  add_circle
                </span>
                <span>Raise a Concern</span>
              </button>
            </div>
          </div>

          {/* Category filter buttons */}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setPage(1);
              }}
              className={`px-3.5 py-2 rounded font-label text-label-sm whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setActiveCategory(cat);
                  setPage(1);
                }}
                className={`px-3.5 py-2 rounded font-label text-label-sm whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-light-primary text-light-on-primary'
                    : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        {/* Error banner if non-503 */}
        {errorMsg && (
          <div role="alert" className="rounded-md border border-light-error bg-light-error-container p-5 flex items-center justify-between gap-4">
            <p className="font-body text-body-md text-light-on-error-container">{errorMsg}</p>
            <button
              type="button"
              onClick={loadBoard}
              className="px-4 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <section aria-label="Loading complaint records" className="grid grid-cols-1 gap-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-3 animate-pulse"
              >
                <div className="h-5 w-2/3 bg-light-surface-container-high rounded" />
                <div className="h-3 w-1/3 bg-light-surface-container rounded" />
                <div className="h-4 w-full bg-light-surface-container rounded" />
              </div>
            ))}
          </section>
        )}

        {/* Complaint Records List */}
        {!loading && records.length > 0 && (
          <section aria-label="Complaint records" className="grid grid-cols-1 gap-4">
            {records.map((item) => {
              const isLong = item.details.length > 220;
              const isExpanded = Boolean(expandedIds[item.id]);
              const shownDetails = isLong && !isExpanded ? `${item.details.slice(0, 220).trimEnd()}...` : item.details;
              const isSafety = item.category === 'Safety & Security';

              return (
                <article
                  key={item.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-3"
                >
                  <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <h2 className="font-title text-title-lg text-light-on-surface text-balance">{item.summary}</h2>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {item.referenceCode} · {item.createdAt} · {item.location}
                      </p>
                    </div>
                    <span
                      className={`self-start px-3 py-1 rounded font-label text-label-sm shrink-0 whitespace-nowrap ${
                        isSafety
                          ? 'bg-light-surface-variant text-light-primary'
                          : 'bg-light-secondary-container text-light-on-secondary-container'
                      }`}
                    >
                      {item.category}
                    </span>
                  </header>
                  <p className="font-body text-body-md text-light-on-surface-variant max-w-prose text-pretty">
                    {shownDetails}
                  </p>
                  {isLong && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="self-start font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                    >
                      {isExpanded ? 'Show less' : 'Read full record'}
                    </button>
                  )}
                </article>
              );
            })}
          </section>
        )}

        {/* Neutral Empty State */}
        {!loading && !errorMsg && records.length === 0 && (
          <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-10 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-headline-lg text-light-outline" aria-hidden="true">
              inbox
            </span>
            <h2 className="font-title text-title-lg text-light-on-surface">No matching complaints visible</h2>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md mx-auto">
              No permitted records match your current search or category filter. Clear your filters to view all
              available complaints.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-lg hover:bg-light-surface-container cursor-pointer"
            >
              Clear Filters
            </button>
          </section>
        )}

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant">
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface disabled:opacity-40 hover:bg-light-surface-container-low cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface disabled:opacity-40 hover:bg-light-surface-container-low cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
