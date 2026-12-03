import { useAuth } from '../context/AuthContext';
import { PortalLayout } from '../components/PortalLayout';
import type { RouteKey } from '../types';

interface LandingPageProps {
  onNavigate: (route: RouteKey) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const { user, portalConfig } = useAuth();

  const hasSupportGuidance =
    Boolean(portalConfig.supportContactText?.trim()) || Boolean(portalConfig.supportHoursText?.trim());

  return (
    <PortalLayout activeRoute="landing" onNavigate={onNavigate} primaryHeaderAction={user ? 'raise-concern' : 'sign-in'}>
      {/* Centered Institutional Masthead */}
      <section className="max-w-6xl mx-auto px-gutter-md md:px-page-margin pt-12 pb-10 md:pt-16 md:pb-12">
        <div className="max-w-3xl mx-auto text-center flex flex-col items-center gap-5">
          <div className="inline-flex items-center gap-2 text-label-sm font-label text-light-secondary">
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              verified_user
            </span>
            <span>Official Campus Portal · MET Institute of Management, Adgaon, Nashik</span>
          </div>

          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
            A single, structured place for campus concerns
          </h1>

          <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
            Students, teaching and non-teaching staff, and campus security guards at MET Institute of Management can
            record campus issues and review permitted complaint records in one transparent portal.
          </p>
        </div>

        {/* Two-Card Primary Action Fork */}
        <div className="max-w-4xl mx-auto mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Card 1: View Complaint Board */}
          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-secondary-container text-light-on-secondary-container">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    forum
                  </span>
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">POLICY-SCOPED</span>
              </div>
              <h2 className="font-headline text-headline-md text-light-on-surface text-balance">
                View Complaint Board
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Inspect campus concerns approved for your audience, filter by facility or safety category, and check
                whether an issue has already been recorded.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('board')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-lg transition-colors duration-150 hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
              >
                <span>Open Complaint Board</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </article>

          {/* Card 2: Raise a Concern */}
          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-surface-variant text-light-primary">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    edit_note
                  </span>
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">DUPLICATE-GUARDED</span>
              </div>
              <h2 className="font-headline text-headline-md text-light-on-surface text-balance">
                Raise a Concern
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Submit a concise, structured report with minimal required fields and receive an immediate reference ID
                once the record is saved.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('submit')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  add_circle
                </span>
                <span>Raise a Concern</span>
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* Eligible Campus Roles Strip */}
      <section className="border-t border-light-outline-variant bg-light-surface-container-low py-12">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin flex flex-col gap-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                Who this portal serves
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-prose text-balance">
                Access and complaint visibility follow MET Nashik policy for each role.
              </p>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant">TENANT: MET_NASHIK</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-2">
              <div className="flex items-center gap-2.5 text-light-primary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  school
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">Students</h3>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Raise classroom, hostel, or campus facility concerns from any phone or laptop and view records approved
                for student visibility.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-2">
              <div className="flex items-center gap-2.5 text-light-secondary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  badge
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">Campus Staff</h3>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Log operational or departmental issues in a consistent format and review relevant campus complaints
                without scattered email threads.
              </p>
            </article>

            <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-2">
              <div className="flex items-center gap-2.5 text-light-primary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  shield
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">Security Guards</h3>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Record gate, lighting, or perimeter observations quickly on mobile or shared duty terminals with
                automatic session timeouts.
              </p>
            </article>
          </div>

          {/* Neutral Scope & Emergency Notice + Approved Help Guidance */}
          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-light-secondary text-title-lg shrink-0 mt-0.5" aria-hidden="true">
                info
              </span>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                This portal records and displays permitted campus complaints. It does not replace established emergency
                dispatch procedures or promise automated resolution timelines.
              </p>
            </div>
            {hasSupportGuidance && (
              <div className="pt-3 border-t border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-label-sm font-label text-light-on-surface-variant">
                {portalConfig.supportContactText && (
                  <span>Help &amp; Guidance: {portalConfig.supportContactText}</span>
                )}
                {portalConfig.supportHoursText && (
                  <span className="font-mono text-mono-sm">{portalConfig.supportHoursText}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </PortalLayout>
  );
}
