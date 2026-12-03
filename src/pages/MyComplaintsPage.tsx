import { useCallback, useEffect, useState } from 'react';
import { PortalLayout } from '../components/PortalLayout';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { formatRoleLabel, type ComplaintRecord, type RouteKey } from '../types';

interface MyComplaintsPageProps {
  onNavigate: (route: RouteKey) => void;
}

export function MyComplaintsPage({ onNavigate }: MyComplaintsPageProps) {
  const { user, handleAuthFailure } = useAuth();
  const [records, setRecords] = useState<ComplaintRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMine = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<{ records: ComplaintRecord[] }>('/api/complaints/mine');
      setRecords(data.records);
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
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to load your submitted complaints.');
    } finally {
      setLoading(false);
    }
  }, [user, handleAuthFailure, onNavigate]);

  useEffect(() => {
    if (user) {
      loadMine();
    } else {
      setLoading(false);
    }
  }, [user, loadMine]);

  if (!user) {
    return (
      <PortalLayout activeRoute="my-complaints" onNavigate={onNavigate} primaryHeaderAction="sign-in">
        <div className="max-w-lg w-full mx-auto px-gutter-md py-16">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8 flex flex-col gap-5">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-variant text-light-primary">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                person
              </span>
            </span>
            <div className="flex flex-col gap-2">
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                Sign in to view your complaints
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Your submission history is private to your signed-in campus account.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('sign-in')}
                className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
              >
                Sign In to Portal
              </button>
              <button
                type="button"
                onClick={() => onNavigate('board')}
                className="px-5 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-lg hover:bg-light-surface-container cursor-pointer"
              >
                Complaint Board
              </button>
            </div>
          </section>
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout activeRoute="my-complaints" onNavigate={onNavigate} primaryHeaderAction="raise-concern">
      <div className="max-w-6xl w-full mx-auto px-gutter-md md:px-page-margin py-8 md:py-12 flex flex-col gap-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-light-outline-variant pb-6">
          <div className="flex flex-col gap-2">
            <div className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-secondary">
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                person
              </span>
              <span>
                Signed in: {formatRoleLabel(user.role)} · {user.campusId}
              </span>
            </div>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
              My Submitted Complaints
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">
              Records you have submitted under your account. Visibility reflects institutional moderation policy, not
              resolution progress.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-label text-label-sm text-light-on-surface-variant">Your records:</span>
            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded bg-light-surface-container-high text-light-on-surface font-mono text-mono-sm tabular-nums">
              {records.length}
            </span>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-md border border-light-error bg-light-error-container p-5 flex items-center justify-between gap-4">
            <p className="font-body text-body-md text-light-on-error-container">{errorMsg}</p>
            <button
              type="button"
              onClick={loadMine}
              className="px-4 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loading && (
          <section className="grid grid-cols-1 gap-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-3 animate-pulse"
              >
                <div className="h-5 w-1/2 bg-light-surface-container-high rounded" />
                <div className="h-3 w-1/3 bg-light-surface-container rounded" />
                <div className="h-4 w-full bg-light-surface-container rounded" />
              </div>
            ))}
          </section>
        )}

        {!loading && records.length > 0 && (
          <section aria-label="Your submitted complaints" className="grid grid-cols-1 gap-4">
            {records.map((item) => {
              const statusLabel =
                item.moderationStatus === 'approved'
                  ? 'Visible to Campus'
                  : item.moderationStatus === 'hidden'
                    ? 'Hidden by Policy'
                    : 'Pending Review';
              const statusStyle =
                item.moderationStatus === 'approved'
                  ? 'bg-light-secondary-container text-light-on-secondary-container'
                  : item.moderationStatus === 'hidden'
                    ? 'bg-light-error-container text-light-on-error-container'
                    : 'bg-light-surface-container-high text-light-on-surface-variant';

              return (
                <article
                  key={item.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-3"
                >
                  <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <h2 className="font-title text-title-lg text-light-on-surface text-balance">{item.summary}</h2>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {item.referenceCode} · {item.createdAt} · {item.category} · {item.location}
                      </p>
                    </div>
                    <span className={`self-start px-3 py-1 rounded font-label text-label-sm shrink-0 whitespace-nowrap ${statusStyle}`}>
                      {statusLabel}
                    </span>
                  </header>
                  <p className="font-body text-body-md text-light-on-surface-variant max-w-prose text-pretty">
                    {item.details}
                  </p>
                </article>
              );
            })}
          </section>
        )}

        {!loading && !errorMsg && records.length === 0 && (
          <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-10 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-headline-lg text-light-outline" aria-hidden="true">
              inbox
            </span>
            <h2 className="font-title text-title-lg text-light-on-surface">No submitted complaints yet</h2>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md mx-auto">
              Concerns you record under your campus account will appear here with their current visibility status.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('submit')}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
            >
              Raise a Concern
            </button>
          </section>
        )}
      </div>
    </PortalLayout>
  );
}
