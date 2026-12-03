import type { RouteKey } from '../types';

interface AccessDeniedPageProps {
  onNavigate: (route: RouteKey) => void;
}

export function AccessDeniedPage({ onNavigate }: AccessDeniedPageProps) {
  return (
    <div className="min-h-screen flex flex-col justify-between p-gutter-md md:p-page-margin bg-light-surface text-light-on-surface font-body">
      <header className="max-w-lg w-full mx-auto flex items-center justify-between gap-4 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-2.5 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-light-primary"
        >
          <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-primary text-light-on-primary">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              account_balance
            </span>
          </span>
          <span className="font-title text-title-md text-light-on-surface">MET Campus Voice</span>
        </button>
        <span className="font-mono text-mono-sm text-light-on-surface-variant">HTTP 403</span>
      </header>

      <main className="max-w-lg w-full mx-auto my-8">
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8 flex flex-col gap-5">
          <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-error-container text-light-on-error-container">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              gpp_maybe
            </span>
          </span>
          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
              Access not permitted
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              Your current campus role does not have permission to view this section. No restricted records are
              displayed here, and this access check has been logged.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('board')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
            >
              Return to Complaint Board
            </button>
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-lg hover:bg-light-surface-container cursor-pointer"
            >
              Portal Home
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
