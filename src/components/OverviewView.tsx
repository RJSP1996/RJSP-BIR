/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AlertTriangle, ArrowRight, RefreshCw, X } from 'lucide-react';
import { formatDateReadable, formatPhp, formatTin } from '../../shared/birForms';
import type {
  FiledReturn,
  FilingObligation,
  ScanLogEntry,
  TaxpayerProfile,
} from '../../shared/types';
import type { TaxSummaryStats } from '../lib/calculations';
import { computeTimelineSeries } from '../lib/calculations';
import type { NavTab } from './Sidebar';
import { TaxChart } from './TaxChart';

interface OverviewViewProps {
  profile: TaxpayerProfile;
  filedReturns: FiledReturn[];
  obligations: FilingObligation[];
  stats: TaxSummaryStats;
  latestScan: ScanLogEntry | null;
  currencySymbol: string;
  fiscalYearFilter: number | 'all';
  availableYears: number[];
  isSyncing: boolean;
  onChangeYearFilter: (year: number | 'all') => void;
  onSyncNow: () => void;
  onNavigate: (tab: NavTab) => void;
}

const REGIME_LABELS: Record<TaxpayerProfile['taxRegime'], string> = {
  '8_percent': '8% Flat Income Tax Rate',
  graduated_osd: 'Graduated Rates + OSD',
  graduated_itemized: 'Graduated Rates + Itemized',
  corporate_rcit: 'Corporate RCIT',
  exempt: 'Tax Exempt',
};

function obligationStatusLabel(o: FilingObligation): { text: string; className: string } {
  switch (o.status) {
    case 'filed':
      return { text: 'Filed', className: 'text-[var(--accent)]' };
    case 'overdue':
      return { text: `Overdue (${Math.abs(o.daysUntilDue)}d)`, className: 'text-red-400' };
    case 'due-soon':
      return {
        text: o.daysUntilDue === 0 ? 'Due today' : `Due in ${o.daysUntilDue}d`,
        className: 'text-amber-400',
      };
    default:
      return {
        text: o.dueDate ? `In ${o.daysUntilDue}d` : 'As needed',
        className: 'text-[var(--text-muted)]',
      };
  }
}

export function OverviewView({
  profile,
  filedReturns,
  obligations,
  stats,
  latestScan,
  currencySymbol,
  fiscalYearFilter,
  availableYears,
  isSyncing,
  onChangeYearFilter,
  onSyncNow,
  onNavigate,
}: OverviewViewProps) {
  const chartData = computeTimelineSeries(filedReturns);
  const recentReturns = filedReturns.slice(0, 6);
  const fullAddress = [
    profile.streetAddress,
    profile.barangay,
    profile.cityMunicipality,
    profile.province,
    profile.zipCode,
  ]
    .filter(Boolean)
    .join(', ');

  const isProfileEmpty = !profile.fullName.trim() && !profile.tin.trim();
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const urgentObligations = obligations.filter(
    (o) => o.status === 'overdue' || (o.status === 'due-soon' && o.daysUntilDue <= 14)
  );
  const overdueCount = urgentObligations.filter((o) => o.status === 'overdue').length;

  return (
    <div className="fade-enter space-y-5">
      {/* Header Row */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            {profile.fullName || 'No Taxpayer Profile Configured'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
            <span className="font-mono-num">
              TIN {formatTin(profile.tin, profile.branchCode)}
            </span>
            <span className="text-[var(--text-muted)]" aria-hidden="true">
              ·
            </span>
            <span>RDO {profile.rdoCode || '—'}{profile.rdoName ? ` ${profile.rdoName}` : ''}</span>
            <span className="text-[var(--text-muted)]" aria-hidden="true">
              ·
            </span>
            <span>{REGIME_LABELS[profile.taxRegime]}</span>
          </div>
          {fullAddress && (
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{fullAddress}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {availableYears.length > 0 && (
            <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onChangeYearFilter('all')}
                className={`btn-tactile rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
                  fiscalYearFilter === 'all'
                    ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                All Years
              </button>
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => onChangeYearFilter(yr)}
                  className={`btn-tactile font-mono-num rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
                    fiscalYearFilter === yr
                      ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            className="btn-tactile flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Scanning...' : 'Sync eBIRForms'}
          </button>
        </div>
      </div>

      {/* Prompt to set up profile when blank */}
      {isProfileEmpty && (
        <div className="flex flex-col gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
          <span>
            Start by entering your BIR registration details, selecting the forms you file, and connecting your local eBIRForms folder.
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="btn-tactile font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              Set up profile
            </button>
            <span className="text-[var(--border-strong)]" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => onNavigate('sync')}
              className="btn-tactile font-medium text-[var(--text-primary)] hover:underline whitespace-nowrap"
            >
              Connect folder
            </button>
          </div>
        </div>
      )}

      {/* In-app reminder banner for overdue or upcoming (<=14d) BIR deadlines */}
      {!bannerDismissed && urgentObligations.length > 0 && (
        <div
          role="status"
          data-testid="deadline-reminder-banner"
          className={`flex flex-col gap-3 rounded-lg border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
            overdueCount > 0
              ? 'border-red-500/35 bg-red-500/10 text-red-100'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-100'
          }`}
        >
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <AlertTriangle
              className={`h-4 w-4 shrink-0 mt-0.5 sm:mt-0 ${
                overdueCount > 0 ? 'text-red-400' : 'text-amber-400'
              }`}
            />
            <span className="leading-snug">
              <strong>
                {overdueCount > 0
                  ? `${overdueCount} overdue filing${overdueCount === 1 ? '' : 's'}`
                  : `${urgentObligations.length} upcoming deadline${urgentObligations.length === 1 ? '' : 's'}`}
                :
              </strong>{' '}
              {urgentObligations
                .slice(0, 3)
                .map((o) =>
                  o.status === 'overdue'
                    ? `${o.formCode} (${o.periodLabel}, overdue ${Math.abs(o.daysUntilDue)}d)`
                    : `${o.formCode} (${o.periodLabel}, due ${o.daysUntilDue === 0 ? 'today' : `in ${o.daysUntilDue}d`})`
                )
                .join(' · ')}
              {urgentObligations.length > 3 ? ` · +${urgentObligations.length - 3} more` : ''}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="btn-tactile flex items-center gap-1 font-semibold underline-offset-2 hover:underline whitespace-nowrap"
            >
              View Calendar
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Dismiss deadline reminder"
              onClick={() => setBannerDismissed(true)}
              className="rounded p-1 opacity-75 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 4-Column KPI Summary Row */}
      <section aria-label="Tax summary metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Filed Returns</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--text-primary)]">
            {stats.totalFiledCount}
          </div>
          <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            {latestScan
              ? `${latestScan.draftsExcluded} unfiled draft(s) excluded`
              : 'Only confirmed filings shown'}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Total Tax Paid</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--text-primary)]">
            {formatPhp(stats.totalAmountPaid, currencySymbol)}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono-num text-[11px] text-[var(--text-muted)]">
            <span className="whitespace-nowrap">Due {formatPhp(stats.totalTaxDue, currencySymbol)}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Credits {formatPhp(stats.totalTaxCredits, currencySymbol)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Tax Savings Balance</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--text-primary)]">
            {formatPhp(stats.currentSavingsBalance, currencySymbol)}
          </div>
          <div className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            {stats.totalTargetAmount > 0
              ? `${stats.savingsCoveragePct}% of ${formatPhp(stats.totalTargetAmount, currencySymbol)} target`
              : 'Set a filing savings target'}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Reported Gross Sales</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--text-primary)]">
            {formatPhp(stats.totalGrossSales, currencySymbol)}
          </div>
          <div className="mt-1.5 font-mono-num text-[11px] text-[var(--text-muted)]">
            Penalties {formatPhp(stats.totalPenalties, currencySymbol)}
          </div>
        </div>
      </section>

      {/* Main Split: Chart + Upcoming Filing Obligations */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Filed Tax History
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Tax due versus amount paid across synced eBIRForms returns
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="btn-tactile flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              Export
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="my-auto">
            <TaxChart data={chartData} currencySymbol={currencySymbol} />
          </div>
        </section>

        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Required Forms & Due Dates
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Computed from your active taxpayer profile
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="btn-tactile flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              Calendar
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {obligations.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              No BIR forms selected yet. Add your required forms in Taxpayer Profile.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {obligations.map((o) => {
                const status = obligationStatusLabel(o);
                return (
                  <li key={o.formCode} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[13px]">
                        <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                          {o.formCode}
                        </span>
                        <span className="truncate text-[var(--text-secondary)]">{o.title}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {o.frequency} · {o.periodLabel}
                        {o.dueDate ? ` · Due ${formatDateReadable(o.dueDate)}` : ''}
                      </div>
                    </div>
                    <span className={`font-mono-num shrink-0 text-[11px] font-medium ${status.className}`}>
                      {status.text}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Recent Filed Returns Ledger */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Recent Filed Returns
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Only confirmed filings are stored and displayed here
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('returns')}
            className="btn-tactile flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
          >
            View all ({filedReturns.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentReturns.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-[var(--text-secondary)]">
              No filed returns recorded yet.
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Sync your eBIRForms directory or upload XML files to populate this ledger.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('sync')}
              className="btn-tactile mt-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-hover)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              Open eBIRForms Sync
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="px-5 py-2.5">Form</th>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5">Date Filed</th>
                  <th className="px-4 py-2.5">Confirmation No.</th>
                  <th className="px-4 py-2.5 text-right">Tax Due</th>
                  <th className="px-5 py-2.5 text-right">Amount Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {recentReturns.map((r) => (
                  <tr
                    key={r.id}
                    className="transition-colors hover:bg-[var(--bg-surface-hover)]"
                  >
                    <td className="font-mono-num px-5 py-3 font-medium text-[var(--text-primary)]">
                      {r.formCode}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{r.returnPeriod}</td>
                    <td className="font-mono-num px-4 py-3 text-[var(--text-secondary)]">
                      {formatDateReadable(r.dateFiled)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-xs text-[var(--text-muted)]">
                      {r.confirmationNumber}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-[var(--text-secondary)]">
                      {formatPhp(r.taxDue, currencySymbol)}
                    </td>
                    <td className="font-mono-num px-5 py-3 text-right font-medium text-[var(--text-primary)]">
                      {formatPhp(r.amountPaid, currencySymbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
