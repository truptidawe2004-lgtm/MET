import React, { useCallback, useEffect, useState } from 'react';
import { PortalLayout } from '../components/PortalLayout';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import {
  formatRoleLabel,
  type AdminOverviewResponse,
  type ModerationStatus,
  type PortalConfig,
  type RouteKey,
  type UserRole,
} from '../types';

interface AdminDashboardPageProps {
  onNavigate: (route: RouteKey) => void;
}

type AdminTab = 'moderation' | 'users' | 'audit' | 'policy';

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const { user, refreshBootstrap, handleAuthFailure } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('moderation');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [modFilter, setModFilter] = useState<'all' | ModerationStatus>('all');
  const [modReasons, setModReasons] = useState<Record<number, string>>({});

  // New campus account provisioning
  const [newCampusId, setNewCampusId] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('student');
  const [creatingUser, setCreatingUser] = useState(false);

  // Policy settings form
  const [policyForm, setPolicyForm] = useState<PortalConfig | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setActionError(null);
    try {
      const data = await apiFetch<AdminOverviewResponse>('/api/admin/overview');
      setOverview(data);
      setPolicyForm(data.settings);
    } catch (err) {
      const outcome = handleAuthFailure(err);
      if (outcome === 'expired') {
        onNavigate('sign-in');
        return;
      }
      if (outcome === 'forbidden') {
        onNavigate('access-denied');
        return;
      }
      if (outcome === 'unavailable') {
        onNavigate('unavailable');
        return;
      }
      setActionError(err instanceof ApiError ? err.message : 'Unable to load administrative records.');
    } finally {
      setLoading(false);
    }
  }, [handleAuthFailure, onNavigate]);

  useEffect(() => {
    if (!user) {
      onNavigate('sign-in');
      return;
    }
    if (user.role !== 'admin') {
      // Also trigger server check or go directly to Access Denied
      loadOverview();
      return;
    }
    loadOverview();
  }, [user, loadOverview, onNavigate]);

  const handleModerate = async (complaintId: number, decision: ModerationStatus) => {
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch(`/api/admin/complaints/${complaintId}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason: modReasons[complaintId] || '' }),
      });
      setActionNotice(
        decision === 'approved'
          ? 'Record approved for campus complaint board.'
          : 'Record hidden from standard views and logged.'
      );
      await loadOverview();
    } catch (err) {
      const outcome = handleAuthFailure(err);
      if (outcome === 'expired') return onNavigate('sign-in');
      if (outcome === 'forbidden') return onNavigate('access-denied');
      setActionError(err instanceof ApiError ? err.message : 'Failed to update moderation status.');
    }
  };

  const handleToggleUserStatus = async (userId: number, nextStatus: 'active' | 'disabled') => {
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setActionNotice(`Account status updated to ${nextStatus} and logged.`);
      await loadOverview();
    } catch (err) {
      const outcome = handleAuthFailure(err);
      if (outcome === 'expired') return onNavigate('sign-in');
      if (outcome === 'forbidden') return onNavigate('access-denied');
      setActionError(err instanceof ApiError ? err.message : 'Failed to update user access.');
    }
  };

  const handleChangeUserRole = async (userId: number, role: UserRole) => {
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setActionNotice(`Updated role assignment to ${formatRoleLabel(role)}.`);
      await loadOverview();
    } catch (err) {
      const outcome = handleAuthFailure(err);
      if (outcome === 'expired') return onNavigate('sign-in');
      if (outcome === 'forbidden') return onNavigate('access-denied');
      setActionError(err instanceof ApiError ? err.message : 'Failed to change user role.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCampusId.trim()) return;
    setCreatingUser(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ campusId: newCampusId.trim(), role: newUserRole }),
      });
      setNewCampusId('');
      setActionNotice('Campus account provisioned and ready for member activation.');
      await Promise.all([loadOverview(), refreshBootstrap()]);
    } catch (err) {
      const outcome = handleAuthFailure(err);
      if (outcome === 'expired') return onNavigate('sign-in');
      if (outcome === 'forbidden') return onNavigate('access-denied');
      setActionError(err instanceof ApiError ? err.message : 'Failed to create campus account.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyForm) return;
    setSavingPolicy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(policyForm),
      });
      setActionNotice('Portal visibility and support settings updated.');
      await Promise.all([loadOverview(), refreshBootstrap()]);
    } catch (err) {
      const outcome = handleAuthFailure(err);
      if (outcome === 'expired') return onNavigate('sign-in');
      if (outcome === 'forbidden') return onNavigate('access-denied');
      setActionError(err instanceof ApiError ? err.message : 'Failed to save portal settings.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const filteredComplaints = (overview?.complaints || []).filter((c) =>
    modFilter === 'all' ? true : c.moderationStatus === modFilter
  );

  return (
    <PortalLayout activeRoute="admin" onNavigate={onNavigate} primaryHeaderAction="sign-out">
      <div className="max-w-6xl w-full mx-auto px-gutter-md md:px-page-margin py-8 md:py-12 flex flex-col gap-8">
        {/* Admin Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-light-outline-variant pb-6">
          <div className="flex flex-col gap-2">
            <div className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-secondary">
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                admin_panel_settings
              </span>
              <span>Tenant Administrator · MET_NASHIK</span>
            </div>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
              Administration &amp; Moderation
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">
              Review pending complaint visibility, manage authorized campus accounts, and inspect append-only audit
              events.
            </p>
          </div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">AUDIT-LOGGED SESSION</span>
        </div>

        {/* Glanceable Summary Metrics */}
        <section aria-label="Operational summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
          <div className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Pending Moderation</span>
            <span className="font-headline text-headline-lg text-light-primary tabular-nums">
              {overview ? overview.metrics.pendingModeration : '—'}
            </span>
          </div>
          <div className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Active Campus Accounts</span>
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {overview ? overview.metrics.activeAccounts : '—'}
            </span>
          </div>
          <div className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">Audit Events (24h)</span>
            <span className="font-headline text-headline-lg text-light-secondary tabular-nums">
              {overview ? overview.metrics.auditEvents24h : '—'}
            </span>
          </div>
        </section>

        {actionError && (
          <div role="alert" className="rounded border border-light-error bg-light-error-container p-4 text-body-md text-light-on-error-container">
            {actionError}
          </div>
        )}
        {actionNotice && (
          <div role="status" className="rounded border border-light-secondary bg-light-secondary-container p-4 text-body-md text-light-on-secondary-container">
            {actionNotice}
          </div>
        )}

        {/* Admin Section Tabs */}
        <div className="flex flex-col gap-6">
          <div role="tablist" aria-label="Admin modules" className="flex flex-wrap items-center gap-2 border-b border-light-outline-variant pb-3">
            {(
              [
                { id: 'moderation', label: 'Moderation Queue' },
                { id: 'users', label: 'User Access' },
                { id: 'audit', label: 'Audit Log' },
                { id: 'policy', label: 'Portal Policy' },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded font-label text-label-lg whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? 'bg-light-primary text-light-on-primary'
                      : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {loading && !overview ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-8 text-center font-body text-body-md text-light-on-surface-variant">
              Loading administrative records...
            </div>
          ) : null}

          {/* Tab 1: Moderation Queue */}
          {!loading && overview && activeTab === 'moderation' && (
            <section role="tabpanel" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'All Records' },
                    { id: 'pending', label: 'Pending Review' },
                    { id: 'approved', label: 'Approved' },
                    { id: 'hidden', label: 'Hidden' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setModFilter(f.id)}
                    className={`px-3 py-1.5 rounded font-label text-label-sm whitespace-nowrap cursor-pointer ${
                      modFilter === f.id
                        ? 'bg-light-secondary text-light-on-secondary'
                        : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredComplaints.length === 0 ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-8 text-center font-body text-body-md text-light-on-surface-variant">
                  No complaint records in this moderation view.
                </div>
              ) : (
                filteredComplaints.map((c) => {
                  const badgeStyle =
                    c.moderationStatus === 'approved'
                      ? 'bg-light-secondary-container text-light-on-secondary-container'
                      : c.moderationStatus === 'hidden'
                        ? 'bg-light-error-container text-light-on-error-container'
                        : 'bg-light-surface-container-high text-light-on-surface-variant';
                  const badgeLabel =
                    c.moderationStatus === 'approved'
                      ? 'Approved'
                      : c.moderationStatus === 'hidden'
                        ? 'Hidden'
                        : 'Pending Review';

                  return (
                    <article
                      key={c.id}
                      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 flex flex-col gap-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex flex-col gap-1">
                          <h2 className="font-title text-title-lg text-light-on-surface text-balance">{c.summary}</h2>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                            {c.referenceCode} · {c.createdAt} · {c.category} · {c.location}
                          </p>
                          {c.creatorCampusId && (
                            <p className="font-label text-label-sm text-light-on-surface-variant">
                              Submitter (admin-only): <span className="font-mono">{c.creatorCampusId}</span>
                            </p>
                          )}
                        </div>
                        <span className={`self-start px-3 py-1 rounded font-label text-label-sm shrink-0 whitespace-nowrap ${badgeStyle}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface-variant max-w-prose text-pretty">
                        {c.details}
                      </p>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-light-outline-variant">
                        <input
                          type="text"
                          value={modReasons[c.id] || ''}
                          onChange={(e) => setModReasons((prev) => ({ ...prev, [c.id]: e.target.value }))}
                          placeholder="Optional policy reason for audit log"
                          className="flex-1 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                        />
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {c.moderationStatus !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleModerate(c.id, 'approved')}
                              className="px-4 py-2 rounded bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-90 cursor-pointer"
                            >
                              Approve for Board
                            </button>
                          )}
                          {c.moderationStatus !== 'hidden' && (
                            <button
                              type="button"
                              onClick={() => handleModerate(c.id, 'hidden')}
                              className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-error font-label text-label-sm hover:bg-light-error-container cursor-pointer"
                            >
                              Hide Record
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          )}

          {/* Tab 2: User Access */}
          {!loading && overview && activeTab === 'users' && (
            <section role="tabpanel" className="flex flex-col gap-5">
              {/* Provision new account */}
              <form
                onSubmit={handleCreateUser}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col md:flex-row md:items-end gap-4"
              >
                <label className="flex-1 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Provision Campus ID</span>
                  <input
                    type="text"
                    required
                    value={newCampusId}
                    onChange={(e) => setNewCampusId(e.target.value)}
                    placeholder="e.g., mba2026.210 or sec.gate05"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </label>
                <label className="w-full md:w-48 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">Assigned Role</span>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="student">Student</option>
                    <option value="staff">Staff</option>
                    <option value="security_guard">Security Guard</option>
                    <option value="admin">Administrator</option>
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
                >
                  {creatingUser ? 'Adding...' : 'Add Account'}
                </button>
              </form>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="border-b border-light-outline-variant bg-light-surface-container-low">
                    <tr>
                      <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Account ID</th>
                      <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Role</th>
                      <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Credentials</th>
                      <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Status</th>
                      <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Access Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {overview.users.map((u) => {
                      const isSelf = u.id === user?.id;
                      return (
                        <tr key={u.id}>
                          <td className="px-5 py-4 font-mono text-mono-sm text-light-on-surface">{u.campusId}</td>
                          <td className="px-5 py-4">
                            <select
                              aria-label={`Role for ${u.campusId}`}
                              disabled={isSelf}
                              value={u.role}
                              onChange={(e) => handleChangeUserRole(u.id, e.target.value as UserRole)}
                              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1 font-body text-body-md text-light-on-surface disabled:opacity-60"
                            >
                              <option value="student">Student</option>
                              <option value="staff">Staff</option>
                              <option value="security_guard">Security Guard</option>
                              <option value="admin">Administrator</option>
                            </select>
                          </td>
                          <td className="px-5 py-4 font-label text-label-sm text-light-on-surface-variant">
                            {u.isActivated ? 'Activated' : 'Awaiting activation'}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`px-2.5 py-0.5 rounded font-label text-label-sm ${
                                u.status === 'active'
                                  ? 'bg-light-secondary-container text-light-on-secondary-container'
                                  : 'bg-light-surface-container-high text-light-on-surface-variant'
                              }`}
                            >
                              {u.status === 'active' ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            {isSelf ? (
                              <span className="font-label text-label-sm text-light-on-surface-variant">Current session</span>
                            ) : u.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() => handleToggleUserStatus(u.id, 'disabled')}
                                className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                              >
                                Disable Account
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleUserStatus(u.id, 'active')}
                                className="font-label text-label-sm text-light-secondary hover:underline cursor-pointer"
                              >
                                Enable Account
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Tab 3: Audit Log */}
          {!loading && overview && activeTab === 'audit' && (
            <section role="tabpanel" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="border-b border-light-outline-variant bg-light-surface-container-low">
                  <tr>
                    <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Timestamp (IST)</th>
                    <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Actor</th>
                    <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Action</th>
                    <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Target</th>
                    <th className="px-5 py-3.5 font-label text-label-sm text-light-on-surface-variant">Context</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {overview.auditEvents.map((evt) => (
                    <tr key={evt.id}>
                      <td className="px-5 py-4 font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                        {evt.createdAt}
                      </td>
                      <td className="px-5 py-4 font-mono text-mono-sm text-light-on-surface whitespace-nowrap">
                        {evt.actorCampusId}
                      </td>
                      <td className="px-5 py-4 font-body text-body-md text-light-on-surface">{evt.summary}</td>
                      <td className="px-5 py-4 font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap">
                        {evt.targetId}
                      </td>
                      <td className="px-5 py-4 font-label text-label-sm text-light-on-surface-variant">
                        {evt.details || evt.actionType}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Tab 4: Portal Policy & Help Guidance */}
          {!loading && overview && policyForm && activeTab === 'policy' && (
            <section role="tabpanel" className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 md:p-8">
              <form onSubmit={handleSavePolicy} className="flex flex-col gap-6 max-w-2xl">
                <div className="flex flex-col gap-3">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyForm.allowPublicBoardRead}
                      onChange={(e) =>
                        setPolicyForm((p) => (p ? { ...p, allowPublicBoardRead: e.target.checked } : p))
                      }
                      className="mt-1 rounded text-light-primary focus:ring-light-primary"
                    />
                    <span className="flex flex-col">
                      <span className="font-label text-label-lg text-light-on-surface">
                        Allow public viewing of approved Complaint Board
                      </span>
                      <span className="font-body text-body-md text-light-on-surface-variant">
                        When disabled, visitors must sign in before viewing any approved complaint records.
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyForm.requireModeration}
                      onChange={(e) =>
                        setPolicyForm((p) => (p ? { ...p, requireModeration: e.target.checked } : p))
                      }
                      className="mt-1 rounded text-light-primary focus:ring-light-primary"
                    />
                    <span className="flex flex-col">
                      <span className="font-label text-label-lg text-light-on-surface">
                        Require administrator moderation before board display
                      </span>
                      <span className="font-body text-body-md text-light-on-surface-variant">
                        New submissions enter the Pending Review queue until approved by an administrator.
                      </span>
                    </span>
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Inactivity session timeout (minutes)
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={policyForm.sessionTimeoutMinutes}
                    onChange={(e) =>
                      setPolicyForm((p) =>
                        p ? { ...p, sessionTimeoutMinutes: Number(e.target.value) || 30 } : p
                      )
                    }
                    className="w-40 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2 font-mono text-mono-sm text-light-on-surface tabular-nums"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Institution-approved Help &amp; Contact Guidance (leave blank to omit on Landing Page)
                  </span>
                  <input
                    type="text"
                    maxLength={200}
                    value={policyForm.supportContactText}
                    onChange={(e) =>
                      setPolicyForm((p) => (p ? { ...p, supportContactText: e.target.value } : p))
                    }
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2 font-body text-body-md text-light-on-surface"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-light-on-surface">Helpdesk Support Hours</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={policyForm.supportHoursText}
                    onChange={(e) =>
                      setPolicyForm((p) => (p ? { ...p, supportHoursText: e.target.value } : p))
                    }
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2 font-body text-body-md text-light-on-surface"
                  />
                </label>

                <div>
                  <button
                    type="submit"
                    disabled={savingPolicy}
                    className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
                  >
                    {savingPolicy ? 'Saving...' : 'Save Portal Policy'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
