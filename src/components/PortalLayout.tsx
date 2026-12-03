import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { formatRoleLabel, type RouteKey } from '../types';

interface PortalLayoutProps {
  activeRoute: RouteKey;
  onNavigate: (route: RouteKey) => void;
  primaryHeaderAction?: 'sign-in' | 'raise-concern' | 'sign-out';
  children: React.ReactNode;
}

export function PortalLayout({
  activeRoute,
  onNavigate,
  primaryHeaderAction,
  children,
}: PortalLayoutProps) {
  const { user, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ route: RouteKey; label: string }> = [
    { route: 'landing', label: 'Home' },
    { route: 'board', label: 'Complaint Board' },
    { route: 'my-complaints', label: 'My Complaints' },
    { route: 'admin', label: 'Admin' },
  ];

  const handleNav = (route: RouteKey) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    await signOut();
    onNavigate('sign-in');
  };

  const resolvedAction =
    primaryHeaderAction ||
    (activeRoute === 'admin' && user ? 'sign-out' : user ? 'raise-concern' : 'sign-in');

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* Shared Top Navigation */}
      <header className="border-b border-light-outline-variant bg-light-surface-container-lowest">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin py-4 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('landing')}
            className="flex items-center gap-3 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-primary text-light-on-primary shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                account_balance
              </span>
            </span>
            <span className="font-title text-title-md text-light-on-surface whitespace-nowrap shrink-0">
              MET Campus Voice
            </span>
          </button>

          {/* Zone 2: Primary Nav Links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 shrink-0">
            {navItems.map((item) => {
              const isCurrent = activeRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer pb-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded-sm ${
                    isCurrent
                      ? 'text-light-primary border-b-2 border-light-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            {resolvedAction === 'sign-in' && (
              <button
                type="button"
                onClick={() => handleNav('sign-in')}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
              >
                Sign In
              </button>
            )}

            {resolvedAction === 'raise-concern' && (
              <button
                type="button"
                onClick={() => handleNav('submit')}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  edit_note
                </span>
                <span>Raise a Concern</span>
              </button>
            )}

            {resolvedAction === 'sign-out' && (
              <button
                type="button"
                onClick={handleSignOut}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-lg whitespace-nowrap transition-colors duration-150 hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer"
              >
                Sign Out
              </button>
            )}

            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-light-primary cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {mobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-3 flex flex-col gap-1"
          >
            {navItems.map((item) => {
              const isCurrent = activeRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`w-full text-left px-3 py-2.5 rounded font-label text-label-lg transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-light-surface-variant text-light-primary'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNav('submit')}
              className="w-full text-left px-3 py-2.5 rounded font-label text-label-lg text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface cursor-pointer"
            >
              Raise a Concern
            </button>
            {user ? (
              <div className="mt-2 pt-2 border-t border-light-outline-variant flex items-center justify-between px-3 py-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {formatRoleLabel(user.role)} · {user.campusId}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('sign-in')}
                className="w-full text-left px-3 py-2.5 rounded font-label text-label-lg text-light-primary hover:bg-light-surface-container-low cursor-pointer"
              >
                Sign In
              </button>
            )}
          </nav>
        )}
      </header>

      {/* Active Session Strip (only when signed in, quiet utility context) */}
      {user && (
        <div className="border-b border-light-outline-variant bg-light-surface-container-low">
          <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin py-2 flex flex-wrap items-center justify-between gap-2 text-label-sm font-label text-light-on-surface-variant">
            <span>
              Signed in as <strong className="text-light-on-surface font-semibold">{formatRoleLabel(user.role)}</strong>
              <span aria-hidden="true"> · </span>
              <span className="font-mono text-mono-sm">{user.campusId}</span>
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-light-primary hover:underline cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Shared Footer */}
      <footer className="border-t border-light-outline-variant bg-light-surface-container-lowest py-6">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="font-label text-label-sm text-light-on-surface-variant">
            MET Institute of Management, Bhujbal Knowledge City, Adgaon, Nashik
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => handleNav('board')}
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer"
            >
              Complaint Board
            </button>
            <button
              type="button"
              onClick={() => handleNav('submit')}
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer"
            >
              Raise a Concern
            </button>
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('sign-in')}
                className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
