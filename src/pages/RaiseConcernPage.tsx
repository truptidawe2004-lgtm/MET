import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { formatRoleLabel, type ComplaintRecord, type RouteKey } from '../types';

interface RaiseConcernPageProps {
  onNavigate: (route: RouteKey) => void;
}

function makeSubmissionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sub_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

const CATEGORIES = [
  'Campus Facilities',
  'Safety & Security',
  'Academic Spaces',
  'Sanitation & Utilities',
  'Parking & Access',
];

export function RaiseConcernPage({ onNavigate }: RaiseConcernPageProps) {
  const { user, handleAuthFailure } = useAuth();

  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [submissionToken, setSubmissionToken] = useState(() => makeSubmissionToken());

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedRecord, setConfirmedRecord] = useState<ComplaintRecord | null>(null);

  const isGuard = user?.role === 'security_guard';

  const validateClient = useMemo(() => {
    return () => {
      const errs: Record<string, string> = {};
      if (!category.trim()) errs.category = 'Select a complaint category.';
      if (location.trim().length < 2) errs.location = 'Specify the campus building or zone.';
      if (summary.trim().length < 8) errs.summary = 'Enter a short summary (at least 8 characters).';
      if (details.trim().length < 10) errs.details = 'Provide a brief description of the concern (at least 10 characters).';
      return errs;
    };
  }, [category, location, summary, details]);

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col justify-between p-gutter-md md:p-page-margin bg-light-surface text-light-on-surface font-body">
        <header className="max-w-lg w-full mx-auto flex items-center justify-between gap-4 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="inline-flex items-center gap-2 font-label text-label-lg text-light-on-surface-variant hover:text-light-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Portal Home</span>
          </button>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">AUTH REQUIRED</span>
        </header>

        <main className="max-w-lg w-full mx-auto my-8">
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8 flex flex-col gap-5">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-variant text-light-primary">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                lock
              </span>
            </span>
            <div className="flex flex-col gap-2">
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                Sign in to raise a concern
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Only authenticated MET Nashik students, staff, and security guards can record new complaints so
                duplicate submissions and visibility rules are enforced accurately.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('sign-in')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
              >
                Sign In to Portal
              </button>
              <button
                type="button"
                onClick={() => onNavigate('board')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-lg hover:bg-light-surface-container cursor-pointer"
              >
                View Complaint Board
              </button>
            </div>
          </section>
        </main>

        <footer className="max-w-lg w-full mx-auto text-center pb-2">
          <p className="font-label text-label-sm text-light-on-surface-variant">
            MET Institute of Management, Bhujbal Knowledge City, Nashik
          </p>
        </footer>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || confirmedRecord) return;

    const errs = validateClient();
    setFieldErrors(errs);
    setSubmitError(null);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await apiFetch<{ record: ComplaintRecord; duplicatePrevented: boolean }>('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          category: category.trim(),
          location: location.trim(),
          summary: summary.trim(),
          details: details.trim(),
          submissionToken,
        }),
      });
      setConfirmedRecord(res.record);
    } catch (err) {
      const outcome = handleAuthFailure(err);
      if (outcome === 'expired') {
        onNavigate('sign-in');
        return;
      }
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        setSubmitError(
          err.status === 503
            ? 'The portal could not confirm whether your complaint was saved. You can safely retry without creating a duplicate record.'
            : err.message
        );
      } else {
        setSubmitError('Network interruption during submission. Retry safely using the same submission attempt.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    setCategory('');
    setLocation('');
    setSummary('');
    setDetails('');
    setFieldErrors({});
    setSubmitError(null);
    setConfirmedRecord(null);
    setSubmissionToken(makeSubmissionToken());
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* Task Flow Contextual Header */}
      <header className="border-b border-light-outline-variant bg-light-surface-container-lowest">
        <div className="max-w-3xl mx-auto px-gutter-md md:px-page-margin py-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('board')}
            className="inline-flex items-center gap-2 font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Complaint Board</span>
          </button>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">MET NASHIK</span>
        </div>
      </header>

      {/* Main Focused Single-Column Form */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-gutter-md md:px-page-margin py-8 md:py-12 flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            Raise a Campus Concern
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-prose text-pretty">
            Provide only the essential campus details below. Avoid entering personal phone numbers, email addresses, or
            sensitive personal information.
          </p>
        </div>

        {!confirmedRecord ? (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8 flex flex-col gap-6"
          >
            {/* Authenticated Role Context */}
            <div className="flex flex-col gap-2">
              <span className="font-label text-label-lg text-light-on-surface">Verified campus role</span>
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded border border-light-outline-variant bg-light-surface-container-low">
                <span className="font-label text-label-lg text-light-on-surface">
                  {formatRoleLabel(user.role)}
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">{user.campusId}</span>
              </div>
              {isGuard && (
                <p className="font-label text-label-sm text-light-secondary">
                  Using a shared duty terminal? Sign out once your confirmation reference appears.
                </p>
              )}
            </div>

            {submitError && (
              <div role="alert" className="rounded border border-light-error bg-light-error-container p-4 flex items-start gap-2.5">
                <span className="material-symbols-outlined text-light-on-error-container text-title-md shrink-0 mt-0.5" aria-hidden="true">
                  error
                </span>
                <p className="font-body text-body-md text-light-on-error-container">{submitError}</p>
              </div>
            )}

            {/* Category & Campus Location */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Category <span className="text-light-error">*</span>
                </span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.category)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                >
                  <option value="">Select a category</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {fieldErrors.category && (
                  <span role="alert" className="font-label text-label-sm text-light-error">
                    {fieldErrors.category}
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Campus location <span className="text-light-error">*</span>
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.location)}
                  placeholder="e.g., MBA Block B, 2nd Floor"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                {fieldErrors.location && (
                  <span role="alert" className="font-label text-label-sm text-light-error">
                    {fieldErrors.location}
                  </span>
                )}
              </label>
            </div>

            {/* Summary */}
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-lg text-light-on-surface">
                  Concern summary <span className="text-light-error">*</span>
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {summary.length} / 120
                </span>
              </div>
              <input
                type="text"
                maxLength={120}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                aria-invalid={Boolean(fieldErrors.summary)}
                placeholder="Brief, clear headline of the issue"
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
              {fieldErrors.summary && (
                <span role="alert" className="font-label text-label-sm text-light-error">
                  {fieldErrors.summary}
                </span>
              )}
            </label>

            {/* Details */}
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-lg text-light-on-surface">
                  Details <span className="text-light-error">*</span>
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {details.length} / 600
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={600}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                aria-invalid={Boolean(fieldErrors.details)}
                placeholder="Describe what you observed and when it occurred."
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
              {fieldErrors.details && (
                <span role="alert" className="font-label text-label-sm text-light-error">
                  {fieldErrors.details}
                </span>
              )}
            </label>

            {/* Privacy & Duplicate Protection Note */}
            <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-4 flex items-start gap-3">
              <span className="material-symbols-outlined text-light-secondary text-title-md shrink-0 mt-0.5" aria-hidden="true">
                lock
              </span>
              <p className="font-label text-label-sm text-light-on-surface-variant text-pretty">
                Visibility follows MET Nashik policy. Repeated clicks on submit will not create duplicate records.
              </p>
            </div>

            {/* Submit Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => onNavigate('board')}
                className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface text-left cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-150 hover:bg-light-primary-container disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
              >
                <span>{submitting ? 'Recording...' : submitError ? 'Retry Submission' : 'Record Complaint'}</span>
              </button>
            </div>
          </form>
        ) : (
          /* Submission Confirmation Card */
          <section className="bg-light-surface-container-lowest border border-light-secondary rounded-md p-6 md:p-8 flex flex-col gap-5">
            <div className="flex items-start gap-3">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-secondary-container text-light-on-secondary-container shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  check_circle
                </span>
              </span>
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-headline-md text-light-on-surface">Complaint recorded</h2>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  {confirmedRecord.moderationStatus === 'pending'
                    ? 'Your concern has been saved once and queued for administrator moderation before board display.'
                    : 'Your concern has been saved once and published according to MET Nashik visibility policy.'}
                </p>
              </div>
            </div>

            <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">Reference ID</span>
              <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                {confirmedRecord.referenceCode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('board')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
              >
                Return to Complaint Board
              </button>
              <button
                type="button"
                onClick={resetForAnother}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-lg hover:bg-light-surface-container cursor-pointer"
              >
                Record Another Concern
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Shared Footer */}
      <footer className="border-t border-light-outline-variant bg-light-surface-container-lowest py-6">
        <div className="max-w-3xl mx-auto px-gutter-md md:px-page-margin flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="font-label text-label-sm text-light-on-surface-variant">
            MET Institute of Management, Bhujbal Knowledge City, Adgaon, Nashik
          </p>
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer"
          >
            Portal Home
          </button>
        </div>
      </footer>
    </div>
  );
}
