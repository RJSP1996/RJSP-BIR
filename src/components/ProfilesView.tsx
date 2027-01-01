/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatDateReadable, formatPhp, formatTin } from '../../shared/birForms';
import type { ProfileComplianceOverview, ProfileUnfiledForm, TaxRegime } from '../../shared/types';
import type { NavTab } from './Sidebar';

interface ProfilesViewProps {
  profileOverviews: ProfileComplianceOverview[];
  activeProfileId: number;
  currencySymbol: string;
  compactTables: boolean;
  onRefresh: () => Promise<void>;
  onSwitchAndNavigate: (profileId: number, tab: NavTab) => Promise<void>;
  onCreateProfile: (name: string) => Promise<void>;
  onRequestDeleteProfile: (id: number, name: string) => void;
}

type StatusFilter = 'all' | 'unfiled' | 'overdue' | 'up-to-date' | 'no-forms';

const REGIME_SHORT_LABELS: Record<TaxRegime, string> = {
  '8_percent': '8% Flat Rate',
  graduated_osd: 'Graduated + OSD',
  graduated_itemized: 'Graduated + Itemized',
  corporate_rcit: 'Corporate RCIT',
  exempt: 'Tax Exempt',
};

function complianceMeta(p: ProfileComplianceOverview): {
  label: string;
  detail: string;
  className: string;
  dotClass: string;
} {
  if (p.complianceStatus === 'no-forms') {
    return {
      label: 'No forms set',
      detail: 'Select required BIR forms',
      className: 'text-[var(--text-muted)]',
      dotClass: 'bg-[var(--text-muted)]',
    };
  }
  if (p.complianceStatus === 'overdue') {
    return {
      label: `${p.overdueCount} overdue`,
      detail: p.dueSoonCount > 0 ? `+ ${p.dueSoonCount} due soon` : 'Action required',
      className: 'text-red-400',
      dotClass: 'bg-red-400',
    };
  }
  if (p.complianceStatus === 'due-soon') {
    return {
      label: `${p.dueSoonCount} due soon`,
      detail: 'Unfiled within 30 days',
      className: 'text-amber-400',
      dotClass: 'bg-amber-400',
    };
  }
  return {
    label: 'Up to date',
    detail: 'All current filings recorded',
    className: 'text-[var(--accent)]',
    dotClass: 'bg-[var(--accent)]',
  };
}

function unfiledStatusText(item: ProfileUnfiledForm): { text: string; className: string } {
  if (item.status === 'overdue') {
    return {
      text: `Overdue ${Math.abs(item.daysUntilDue)}d`,
      className: 'text-red-400',
    };
  }
  if (item.status === 'due-soon') {
    return {
      text: item.daysUntilDue === 0 ? 'Due today' : `Due in ${item.daysUntilDue}d`,
      className: 'text-amber-400',
    };
  }
  return {
    text: `In ${item.daysUntilDue}d`,
    className: 'text-[var(--text-muted)]',
  };
}

export function ProfilesView({
  profileOverviews,
  activeProfileId,
  currencySymbol,
  compactTables,
  onRefresh,
  onSwitchAndNavigate,
  onCreateProfile,
  onRequestDeleteProfile,
}: ProfilesViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    for (const p of profileOverviews) {
      if (p.overdueCount > 0 || p.dueSoonCount > 0) {
        initial[p.id] = true;
      }
    }
    return initial;
  });
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [creatingBusy, setCreatingBusy] = useState(false);

  // Refresh compliance snapshot whenever user opens All Profiles
  useEffect(() => {
    void onRefresh();
  }, [onRefresh]);

  // Summary metrics across all recorded taxpayer profiles
  const summary = useMemo(() => {
    let totalProfiles = profileOverviews.length;
    let profilesWithUnfiled = 0;
    let totalOverdueForms = 0;
    let totalDueSoonForms = 0;
    let upToDateCount = 0;
    let noFormsCount = 0;

    for (const p of profileOverviews) {
      if (p.overdueCount > 0 || p.dueSoonCount > 0) profilesWithUnfiled++;
      totalOverdueForms += p.overdueCount;
      totalDueSoonForms += p.dueSoonCount;
      if (p.complianceStatus === 'up-to-date') upToDateCount++;
      if (p.complianceStatus === 'no-forms') noFormsCount++;
    }

    return {
      totalProfiles,
      profilesWithUnfiled,
      totalOverdueForms,
      totalDueSoonForms,
      upToDateCount,
      noFormsCount,
    };
  }, [profileOverviews]);

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profileOverviews
      .filter((p) => {
        if (filter === 'unfiled' && p.overdueCount === 0 && p.dueSoonCount === 0) return false;
        if (filter === 'overdue' && p.overdueCount === 0) return false;
        if (filter === 'up-to-date' && p.complianceStatus !== 'up-to-date') return false;
        if (filter === 'no-forms' && p.complianceStatus !== 'no-forms') return false;
        if (!q) return true;
        return (
          p.fullName.toLowerCase().includes(q) ||
          p.tradeName.toLowerCase().includes(q) ||
          p.tin.toLowerCase().includes(q) ||
          p.rdoCode.toLowerCase().includes(q) ||
          p.rdoName.toLowerCase().includes(q) ||
          p.unfiledForms.some((f) => f.formCode.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const rank: Record<ProfileComplianceOverview['complianceStatus'], number> = {
          overdue: 0,
          'due-soon': 1,
          'no-forms': 2,
          'up-to-date': 3,
        };
        return (
          rank[a.complianceStatus] - rank[b.complianceStatus] ||
          b.overdueCount - a.overdueCount ||
          b.dueSoonCount - a.dueSoonCount ||
          (a.fullName || a.tin || '').localeCompare(b.fullName || b.tin || '')
        );
      });
  }, [profileOverviews, search, filter]);

  const toggleExpanded = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingBusy) return;
    setCreatingBusy(true);
    try {
      await onCreateProfile(newName.trim());
      setNewName('');
      setCreating(false);
    } finally {
      setCreatingBusy(false);
    }
  };

  const cellPad = compactTables ? 'py-2' : 'py-3';

  return (
    <div className="fade-enter space-y-5">
      {/* Header Row */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            All Taxpayer Profiles
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Compliance overview across every recorded profile, highlighting overdue and unfiled BIR tax forms for {new Date().getFullYear()}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="btn-tactile flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
          style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          New Profile
        </button>
      </div>

      {/* Inline Quick Create Profile Bar */}
      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className="fade-enter flex flex-col gap-2.5 rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center"
        >
          <div className="flex-1">
            <label htmlFor="new-profile-name-input" className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Taxpayer Name (eBIRForms: Last Name, First Name, Middle Name)
            </label>
            <input
              id="new-profile-name-input"
              type="text"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Last Name, First Name, Middle Name"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 sm:self-end">
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setNewName('');
              }}
              className="btn-tactile rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingBusy}
              className="btn-tactile rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
            >
              {creatingBusy ? 'Creating...' : 'Create Profile'}
            </button>
          </div>
        </form>
      )}

      {/* 4-Column Summary KPI Row */}
      <section aria-label="Multi-profile compliance metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Recorded Profiles</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--text-primary)]">
            {summary.totalProfiles}
          </div>
          <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            {summary.noFormsCount > 0
              ? `${summary.noFormsCount} missing required forms`
              : 'All profiles configured'}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Profiles w/ Unfiled Forms</div>
          <div
            className={`font-mono-num mt-1.5 text-2xl font-semibold ${
              summary.profilesWithUnfiled > 0 ? 'text-amber-400' : 'text-[var(--text-primary)]'
            }`}
          >
            {summary.profilesWithUnfiled}
          </div>
          <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            Overdue or due within 30 days
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Overdue Unfiled Returns</div>
          <div
            className={`font-mono-num mt-1.5 text-2xl font-semibold ${
              summary.totalOverdueForms > 0 ? 'text-red-400' : 'text-[var(--text-primary)]'
            }`}
          >
            {summary.totalOverdueForms}
          </div>
          <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            {summary.totalDueSoonForms > 0
              ? `${summary.totalDueSoonForms} more due within 30 days`
              : 'No past-due returns found'}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Up-to-Date Profiles</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--accent)]">
            {summary.upToDateCount}
          </div>
          <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            No overdue or due-soon filings
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
          {(
            [
              { id: 'all', label: `All (${summary.totalProfiles})` },
              { id: 'unfiled', label: `Unfiled (${summary.profilesWithUnfiled})` },
              { id: 'overdue', label: `Overdue (${profileOverviews.filter((p) => p.overdueCount > 0).length})` },
              { id: 'up-to-date', label: `Up to Date (${summary.upToDateCount})` },
              { id: 'no-forms', label: `No Forms (${summary.noFormsCount})` },
            ] as { id: StatusFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`btn-tactile rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, TIN, RDO, form..."
            aria-label="Search taxpayer profiles"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      </div>

      {/* Profiles Compliance Table */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {filteredProfiles.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-[var(--text-secondary)]">
              {profileOverviews.length === 0
                ? 'No taxpayer profiles have been added or imported yet.'
                : 'No taxpayer profiles match your current filter.'}
            </p>
            {(search || filter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="btn-tactile mt-3 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {filteredProfiles.map((p) => {
              const isActive = p.id === activeProfileId;
              const isExpanded = Boolean(expandedIds[p.id]);
              const meta = complianceMeta(p);
              const actionableForms = p.unfiledForms.filter(
                (f) => f.status === 'overdue' || f.status === 'due-soon'
              );
              const upcomingForms = p.unfiledForms.filter((f) => f.status === 'upcoming');
              const isBusy = busyId === p.id;

              return (
                <div key={p.id} data-testid={`profile-compliance-row-${p.id}`}>
                  <div
                    className={`flex flex-col gap-3 px-4 ${cellPad} transition-colors hover:bg-[var(--bg-surface-hover)]/60 lg:flex-row lg:items-center lg:justify-between lg:px-5`}
                  >
                    {/* Left: Expand toggle + Taxpayer identity */}
                    <div className="flex min-w-0 flex-1 items-start gap-2.5 lg:items-center">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(p.id)}
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? 'Collapse' : 'Expand'} filing status for ${p.fullName || p.tin || 'Taxpayer Profile'}`}
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] lg:mt-0"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleExpanded(p.id)}
                            className="truncate text-left text-[13.5px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                          >
                            {p.fullName || (p.tin ? `TIN ${formatTin(p.tin, p.branchCode)}` : 'Taxpayer Profile')}
                          </button>
                          {isActive && (
                            <span className="font-mono-num text-[10px] font-medium uppercase tracking-wider text-[var(--accent)]">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                          {p.tradeName && (
                            <>
                              <span className="text-[var(--text-secondary)]">{p.tradeName}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="font-mono-num">
                            {p.tin ? `TIN ${formatTin(p.tin, p.branchCode)}` : 'No TIN set'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>RDO {p.rdoCode || '—'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{REGIME_SHORT_LABELS[p.taxRegime]}</span>
                        </div>
                      </div>
                    </div>

                    {/* Middle: Filing counts & compliance status */}
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pl-8 lg:pl-0 lg:shrink-0">
                      <div className="min-w-[84px]">
                        <div className="text-[10.5px] text-[var(--text-muted)]">Filed / Forms</div>
                        <div className="font-mono-num text-xs font-medium text-[var(--text-primary)]">
                          {p.filedReturnsCount}{' '}
                          <span className="text-[var(--text-muted)]">
                            / {p.requiredFormsCount} req
                          </span>
                        </div>
                      </div>

                      <div className="min-w-[100px]">
                        <div className="text-[10.5px] text-[var(--text-muted)]">Tax Paid</div>
                        <div className="font-mono-num text-xs font-medium text-[var(--text-primary)]">
                          {formatPhp(p.totalTaxPaid, currencySymbol)}
                        </div>
                      </div>

                      <div className="min-w-[132px]">
                        <div className={`flex items-center gap-1.5 text-xs font-semibold ${meta.className}`}>
                          <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} />
                          <span>{meta.label}</span>
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                          {meta.detail}
                        </div>
                      </div>

                      {/* Right: Quick Actions */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyId(p.id);
                            try {
                              await onSwitchAndNavigate(
                                p.id,
                                p.complianceStatus === 'no-forms' ? 'profile' : 'overview'
                              );
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="btn-tactile flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] disabled:opacity-60 whitespace-nowrap"
                        >
                          {p.complianceStatus === 'no-forms'
                            ? 'Set Forms'
                            : isActive
                              ? 'Overview'
                              : 'Switch'}
                          <ArrowRight className="h-3 w-3" />
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete profile ${p.fullName || p.tin || 'Taxpayer Profile'}`}
                          onClick={() => onRequestDeleteProfile(p.id, p.fullName)}
                          className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Detail: Unfiled Tax Forms List */}
                  {isExpanded && (
                    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-4 py-3.5 pl-12 lg:px-5 lg:pl-14">
                      {p.complianceStatus === 'no-forms' ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <span className="text-xs text-[var(--text-secondary)]">
                            No required BIR tax forms have been assigned to this profile yet, so unfiled obligations cannot be checked.
                          </span>
                          <button
                            type="button"
                            onClick={() => void onSwitchAndNavigate(p.id, 'profile')}
                            className="btn-tactile flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
                          >
                            Configure required forms
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : actionableForms.length === 0 && upcomingForms.length === 0 ? (
                        <div className="flex items-center gap-2 text-xs text-[var(--accent)]">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>All required BIR forms for this profile are filed and up to date.</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {actionableForms.length > 0 && (
                            <div>
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                                  <AlertTriangle className={`h-3.5 w-3.5 ${p.overdueCount > 0 ? 'text-red-400' : 'text-amber-400'}`} />
                                  Unfiled Tax Forms ({actionableForms.length})
                                </span>
                                <div className="flex items-center gap-3 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => void onSwitchAndNavigate(p.id, 'calendar')}
                                    className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                                  >
                                    Open Calendar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void onSwitchAndNavigate(p.id, 'returns')}
                                    className="font-semibold text-[var(--accent)] hover:underline"
                                  >
                                    Record Return
                                  </button>
                                </div>
                              </div>

                              <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                                <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                                  <thead>
                                    <tr className="border-b border-[var(--border-subtle)] text-[10.5px] font-medium text-[var(--text-muted)]">
                                      <th className="px-3.5 py-2">Form</th>
                                      <th className="px-3 py-2">Description</th>
                                      <th className="px-3 py-2">Period</th>
                                      <th className="px-3 py-2">Due Date</th>
                                      <th className="px-3.5 py-2 text-right">Status</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[var(--border-subtle)]">
                                    {actionableForms.map((item) => {
                                      const st = unfiledStatusText(item);
                                      return (
                                        <tr key={item.id}>
                                          <td className="font-mono-num px-3.5 py-2 font-semibold text-[var(--text-primary)]">
                                            {item.formCode}
                                          </td>
                                          <td className="px-3 py-2 text-[var(--text-secondary)]">
                                            {item.title}
                                          </td>
                                          <td className="px-3 py-2 text-[var(--text-secondary)]">
                                            {item.periodLabel}
                                          </td>
                                          <td className="font-mono-num px-3 py-2 text-[var(--text-secondary)]">
                                            {formatDateReadable(item.dueDate)}
                                          </td>
                                          <td className={`font-mono-num px-3.5 py-2 text-right font-semibold ${st.className}`}>
                                            {st.text}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}

                          {upcomingForms.length > 0 && (
                            <div>
                              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                                <Clock className="h-3.5 w-3.5" />
                                Next Upcoming Deadlines ({upcomingForms.length})
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                                {upcomingForms.slice(0, 6).map((item) => (
                                  <span key={item.id} className="whitespace-nowrap">
                                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                                      {item.formCode}
                                    </span>{' '}
                                    {item.periodLabel}{' '}
                                    <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                                      (due {formatDateReadable(item.dueDate)})
                                    </span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
