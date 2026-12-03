import type { RouteKey } from '../types';

interface ServiceUnavailablePageProps {
  onNavigate: (route: RouteKey) => void;
  onRetry: () => void;
}

export function ServiceUnavailablePage({ onNavigate, onRetry }: ServiceUnavailablePageProps) {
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
        <span className="font-mono text-mono-sm text-light-on-surface-variant">HTTP 503</span>
      </header>

      <main className="max-w-lg w-full mx-auto my-8">
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8 flex flex-col gap-5">
          <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-high text-light-on-surface-variant">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              cloud_off
            </span>
          </span>
          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
              Service temporarily unavailable
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              The campus complaint portal could not reach its records right now. No data was lost; please retry in a
              moment or return later.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                refresh
              </span>
              <span>Retry Request</span>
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
