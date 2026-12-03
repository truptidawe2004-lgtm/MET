import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { formatRoleLabel, type RouteKey, type UserRole } from '../types';

interface SignInPageProps {
  onNavigate: (route: RouteKey) => void;
  redirectAfterLogin?: RouteKey;
}

type AuthTab = 'signin' | 'activate' | 'setup-admin';

export function SignInPage({ onNavigate, redirectAfterLogin }: SignInPageProps) {
  const { bootstrap, sessionNotice, clearSessionNotice, signIn, setupAdmin, registerCampusUser } = useAuth();

  const [tab, setTab] = useState<AuthTab>('signin');
  const [campusId, setCampusId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [regRole, setRegRole] = useState<Exclude<UserRole, 'admin'>>('student');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);

  const needsAdminSetup = Boolean(bootstrap?.needsAdminSetup);
  const unclaimedAccounts = bootstrap?.unclaimedCampusAccounts || [];

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
    setRecoveryNotice(null);
    if (next === 'setup-admin') {
      setCampusId(bootstrap?.adminCampusId || 'admin.met01');
      setPassword('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    clearSessionNotice();

    const trimmedId = campusId.trim();
    if (!trimmedId || !password.trim()) {
      setError('Unable to sign in with those credentials. Check your campus ID and password and try again.');
      return;
    }

    setSubmitting(true);
    try {
      if (tab === 'signin') {
        const loggedUser = await signIn(trimmedId, password);
        if (redirectAfterLogin) {
          onNavigate(redirectAfterLogin);
        } else if (loggedUser.role === 'admin') {
          onNavigate('admin');
        } else {
          onNavigate('board');
        }
      } else if (tab === 'setup-admin') {
        await setupAdmin(trimmedId, password);
        onNavigate('admin');
      } else {
        await registerCampusUser(trimmedId, password, regRole);
        onNavigate(redirectAfterLogin || 'board');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach the authentication service. Please retry.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecovery = async () => {
    setRecovering(true);
    setRecoveryNotice(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/recover', {
        method: 'POST',
        body: JSON.stringify({ campusId: campusId.trim() }),
      });
      setRecoveryNotice(res.message);
    } catch (err) {
      setRecoveryNotice(
        err instanceof ApiError
          ? err.message
          : 'Unable to submit recovery request right now. Please try again.'
      );
    } finally {
      setRecovering(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-gutter-md md:p-page-margin bg-light-surface text-light-on-surface font-body">
      {/* Minimal Auth Header */}
      <header className="max-w-md w-full mx-auto flex items-center justify-between gap-4 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2 font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded cursor-pointer"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          <span>Portal Home</span>
        </button>
        <span className="font-mono text-mono-sm text-light-on-surface-variant">MET_NASHIK</span>
      </header>

      {/* Centered Single Auth Card */}
      <main className="max-w-md w-full mx-auto my-8">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8 flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-primary text-light-on-primary shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  account_balance
                </span>
              </span>
              <span className="font-title text-title-md text-light-on-surface">MET Campus Voice</span>
            </div>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-2">
              {tab === 'setup-admin'
                ? 'Initialize portal admin'
                : tab === 'activate'
                  ? 'Activate campus account'
                  : 'Sign in to your account'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {tab === 'setup-admin'
                ? 'Set the password for the primary MET_NASHIK portal administrator account.'
                : tab === 'activate'
                  ? 'Set a password for your Campus ID to submit complaints and view permitted records.'
                  : 'Use your MET Institute of Management credentials to access role-permitted complaints and submission.'}
            </p>
          </div>

          {/* Segmented Mode Selector */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded bg-light-surface-container-low border border-light-outline-variant">
            <button
              type="button"
              onClick={() => switchTab('signin')}
              className={`flex-1 px-3 py-1.5 rounded font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                tab === 'signin'
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchTab('activate')}
              className={`flex-1 px-3 py-1.5 rounded font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                tab === 'activate'
                  ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Activate ID
            </button>
            {needsAdminSetup && (
              <button
                type="button"
                onClick={() => switchTab('setup-admin')}
                className={`flex-1 px-3 py-1.5 rounded font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                  tab === 'setup-admin'
                    ? 'bg-light-surface-container-lowest text-light-primary border border-light-outline-variant'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                Admin Setup
              </button>
            )}
          </div>

          {/* Session / Redirect Notice */}
          {sessionNotice && (
            <div
              role="status"
              className="rounded border border-light-outline-variant bg-light-surface-container-low p-3.5 flex items-start gap-2.5"
            >
              <span className="material-symbols-outlined text-light-secondary text-title-md shrink-0 mt-0.5" aria-hidden="true">
                info
              </span>
              <p className="font-body text-body-md text-light-on-surface">{sessionNotice}</p>
            </div>
          )}

          {/* Generic Auth Error Banner */}
          {error && (
            <div
              role="alert"
              className="rounded border border-light-error bg-light-error-container p-3.5 flex items-start gap-2.5"
            >
              <span
                className="material-symbols-outlined text-light-on-error-container text-title-md shrink-0 mt-0.5"
                aria-hidden="true"
              >
                error
              </span>
              <p className="font-body text-body-md text-light-on-error-container">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            {tab === 'activate' && (
              <fieldset className="flex flex-col gap-2">
                <legend className="font-label text-label-lg text-light-on-surface mb-1">Your campus role</legend>
                <div className="grid grid-cols-3 gap-2">
                  {(['student', 'staff', 'security_guard'] as const).map((roleOption) => (
                    <label
                      key={roleOption}
                      className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded border cursor-pointer font-label text-label-sm transition-colors ${
                        regRole === roleOption
                          ? 'border-light-primary bg-light-surface-variant text-light-primary'
                          : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface'
                      }`}
                    >
                      <input
                        type="radio"
                        name="reg-role"
                        value={roleOption}
                        checked={regRole === roleOption}
                        onChange={() => setRegRole(roleOption)}
                        className="sr-only"
                      />
                      <span>{formatRoleLabel(roleOption)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">Campus ID or Email</span>
              <input
                type="text"
                autoComplete="username"
                required
                readOnly={tab === 'setup-admin'}
                value={campusId}
                onChange={(e) => setCampusId(e.target.value)}
                placeholder="e.g., mba2026.104 or sec.gate02"
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary read-only:bg-light-surface-container-low"
              />
            </label>

            {/* Quick-select unclaimed institutional Campus IDs during activation */}
            {tab === 'activate' && unclaimedAccounts.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Unclaimed campus accounts ready for activation:
                </span>
                <div className="flex flex-wrap gap-2">
                  {unclaimedAccounts.map((acc) => (
                    <button
                      key={acc.campusId}
                      type="button"
                      onClick={() => {
                        setCampusId(acc.campusId);
                        if (acc.role !== 'admin') setRegRole(acc.role);
                      }}
                      className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface hover:border-light-primary cursor-pointer"
                    >
                      {acc.campusId} ({formatRoleLabel(acc.role)})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-lg text-light-on-surface">
                  {tab === 'signin' ? 'Password' : 'Choose Password (min 8 chars)'}
                </span>
                {tab === 'signin' && (
                  <button
                    type="button"
                    onClick={() => setShowRecovery((prev) => !prev)}
                    className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === 'signin' ? 'Enter your password' : 'Create a strong password'}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-3.5 pr-11 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface focus-visible:outline-2 focus-visible:outline-light-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>

            {/* Shared Device Timeout Notice */}
            <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-3.5 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-light-secondary text-title-md shrink-0 mt-0.5" aria-hidden="true">
                timer
              </span>
              <p className="font-label text-label-sm text-light-on-surface-variant text-pretty">
                On a shared duty terminal? Sessions end automatically after inactivity. Always sign out when finished.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-150 hover:bg-light-primary-container disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
            >
              <span>
                {submitting
                  ? 'Verifying...'
                  : tab === 'setup-admin'
                    ? 'Claim Administrator Account'
                    : tab === 'activate'
                      ? 'Activate & Sign In'
                      : 'Sign In to Portal'}
              </span>
            </button>
          </form>

          {showRecovery && (
            <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-3">
              <p className="font-label text-label-sm text-light-on-surface-variant text-pretty">
                Enter your Campus ID above and request a time-limited verification check. Recovery never discloses
                whether an account exists.
              </p>
              <button
                type="button"
                disabled={recovering}
                onClick={handleRecovery}
                className="self-start px-3.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container cursor-pointer"
              >
                {recovering ? 'Sending request...' : 'Request Recovery Link'}
              </button>
              {recoveryNotice && (
                <p role="status" className="font-label text-label-sm text-light-secondary text-pretty">
                  {recoveryNotice}
                </p>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Minimal Auth Footer */}
      <footer className="max-w-md w-full mx-auto text-center pb-2">
        <p className="font-label text-label-sm text-light-on-surface-variant">
          MET Institute of Management, Bhujbal Knowledge City, Nashik
        </p>
      </footer>
    </div>
  );
}
