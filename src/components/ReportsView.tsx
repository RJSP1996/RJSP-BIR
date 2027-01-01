/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useRef, useState } from 'react';
import { Download, FileJson, Printer, Upload } from 'lucide-react';
import { formatDateReadable, formatPhp, formatTin } from '../../shared/birForms';
import type {
  FiledReturn,
  FilingObligation,
  SavingsEntry,
  TaxpayerProfile,
} from '../../shared/types';
import { api } from '../lib/api';
import {
  computeBreakdownByForm,
  computeTaxSummary,
  filterReturnsByYear,
  getAvailableTaxYears,
} from '../lib/calculations';

interface ReportsViewProps {
  profile: TaxpayerProfile;
  filedReturns: FiledReturn[];
  savingsEntries: SavingsEntry[];
  obligations: FilingObligation[];
  currencySymbol: string;
  onRestoreBackup: (backupObject: unknown) => Promise<void>;
}

export function ReportsView({
  profile,
  filedReturns,
  savingsEntries,
  obligations,
  currencySymbol,
  onRestoreBackup,
}: ReportsViewProps) {
  const availableYears = useMemo(() => getAvailableTaxYears(filedReturns), [filedReturns]);
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    filename: string;
    payload: Record<string, unknown>;
    profileCount: number;
    returnCount: number;
    savingsCount: number;
  } | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoreError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Selected file is not a valid JSON backup.');
      }
      const profileCount = Array.isArray(parsed.profiles)
        ? parsed.profiles.length
        : parsed.profile && typeof parsed.profile === 'object'
          ? 1
          : 0;
      if (profileCount === 0) {
        throw new Error('Backup file does not contain any taxpayer profiles.');
      }
      const returnCount = Array.isArray(parsed.filedReturns) ? parsed.filedReturns.length : 0;
      const savingsCount = Array.isArray(parsed.savingsEntries) ? parsed.savingsEntries.length : 0;
      setPendingRestore({
        filename: file.name,
        payload: parsed,
        profileCount,
        returnCount,
        savingsCount,
      });
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Unable to parse JSON backup file.');
    }
  };

  const scopedReturns = useMemo(
    () => filterReturnsByYear(filedReturns, selectedYear),
    [filedReturns, selectedYear]
  );

  const summary = useMemo(
    () => computeTaxSummary(scopedReturns, savingsEntries, []),
    [scopedReturns, savingsEntries]
  );

  const breakdown = useMemo(() => computeBreakdownByForm(scopedReturns), [scopedReturns]);

  const fullAddress = [
    profile.streetAddress,
    profile.barangay,
    profile.cityMunicipality,
    profile.province,
    profile.zipCode,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="fade-enter space-y-6">
      <div className="no-print flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Exportable Reports
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            All figures are computed directly from your local SQLite records of confirmed filed returns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Report taxable year"
            value={selectedYear === 'all' ? 'all' : String(selectedYear)}
            onChange={(e) =>
              setSelectedYear(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="font-mono-num rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
          >
            <option value="all">All Taxable Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                FY {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => window.print()}
            className="btn-tactile flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Download Actions Row */}
      <section className="no-print grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => api.downloadCsv('returns', selectedYear)}
          className="btn-tactile flex items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]"
        >
          <Download className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <div>
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              Filed Returns CSV
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {scopedReturns.length} confirmed return(s)
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => api.downloadCsv('savings')}
          className="btn-tactile flex items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]"
        >
          <Download className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <div>
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              Tax Savings CSV
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {savingsEntries.length} reserve ledger entry(ies)
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => api.downloadCsv('obligations')}
          className="btn-tactile flex items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]"
        >
          <Download className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <div>
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              Filing Schedule CSV
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {obligations.length} required BIR form(s)
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => api.downloadJsonBackup()}
          className="btn-tactile flex items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]"
        >
          <FileJson className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <div>
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              Full JSON Backup
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              All profiles & records
            </div>
          </div>
        </button>
      </section>

      {/* Plain JSON Restore Bar */}
      <section className="no-print rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">
              Restore from Plain JSON Backup
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Import a previous RJSP BIR backup file (supports both single-profile v1 and multi-profile v2 backups).
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFilePick}
            className="hidden"
          />
          <button
            type="button"
            disabled={restoreBusy}
            data-testid="reports-restore-json-button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-tactile flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-60 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
            Choose Backup JSON
          </button>
        </div>

        {restoreError && (
          <div role="alert" className="mt-3 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {restoreError}
          </div>
        )}

        {pendingRestore && (
          <div className="mt-3 flex flex-col gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <strong className="font-semibold">Replace local database with {pendingRestore.filename}?</strong>{' '}
              Found {pendingRestore.profileCount} profile(s), {pendingRestore.returnCount} filed return(s), and{' '}
              {pendingRestore.savingsCount} savings entry(ies). Existing records will be replaced.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => setPendingRestore(null)}
                className="rounded-md px-2.5 py-1.5 text-xs text-amber-200/80 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoreBusy}
                onClick={async () => {
                  setRestoreBusy(true);
                  setRestoreError(null);
                  try {
                    await onRestoreBackup(pendingRestore.payload);
                    setPendingRestore(null);
                  } catch (err) {
                    setRestoreError(err instanceof Error ? err.message : 'Restore failed.');
                  } finally {
                    setRestoreBusy(false);
                  }
                }}
                className="btn-tactile rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
              >
                {restoreBusy ? 'Restoring...' : 'Confirm Restore'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Printable Report Sheet */}
      <article className="print-surface rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="text-xs font-medium text-[var(--text-muted)]">
              RJSP BIR · Taxpayer Summary Report
            </div>
            <h2 className="font-display mt-1 text-xl font-semibold text-[var(--text-primary)]">
              {profile.fullName || 'Unnamed Taxpayer'}
            </h2>
            <p className="font-mono-num mt-0.5 text-xs text-[var(--text-secondary)]">
              TIN {formatTin(profile.tin, profile.branchCode)} · RDO {profile.rdoCode || '—'}{' '}
              {profile.rdoName}
            </p>
            {fullAddress && (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{fullAddress}</p>
            )}
          </div>
          <div className="text-xs text-[var(--text-muted)] sm:text-right">
            <div>
              Scope: {selectedYear === 'all' ? 'All Taxable Years' : `FY ${selectedYear}`}
            </div>
            <div className="font-mono-num mt-0.5">
              Generated {formatDateReadable(new Date().toISOString().slice(0, 10))}
            </div>
          </div>
        </div>

        {/* Summary Row */}
        <div className="grid grid-cols-2 gap-4 border-b border-[var(--border-subtle)] py-5 md:grid-cols-4">
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Filed Returns</div>
            <div className="font-mono-num mt-1 text-lg font-semibold text-[var(--text-primary)]">
              {summary.totalFiledCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Gross Sales Reported</div>
            <div className="font-mono-num mt-1 text-lg font-semibold text-[var(--text-primary)]">
              {formatPhp(summary.totalGrossSales, currencySymbol)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Total Tax Due</div>
            <div className="font-mono-num mt-1 text-lg font-semibold text-[var(--text-primary)]">
              {formatPhp(summary.totalTaxDue, currencySymbol)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Total Tax Paid</div>
            <div className="font-mono-num mt-1 text-lg font-semibold text-[var(--text-primary)]">
              {formatPhp(summary.totalAmountPaid, currencySymbol)}
            </div>
          </div>
        </div>

        {/* Breakdown by BIR Form */}
        <div className="mt-6">
          <h3 className="font-display mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Summary by BIR Form
          </h3>
          {breakdown.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No filed returns in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="py-2 pr-4">BIR Form</th>
                    <th className="py-2 px-4 text-right">Filings</th>
                    <th className="py-2 px-4 text-right">Gross Sales</th>
                    <th className="py-2 px-4 text-right">Tax Due</th>
                    <th className="py-2 pl-4 text-right">Amount Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {breakdown.map((row) => (
                    <tr key={row.formCode}>
                      <td className="font-mono-num py-2.5 pr-4 font-semibold text-[var(--text-primary)]">
                        {row.formCode}
                      </td>
                      <td className="font-mono-num py-2.5 px-4 text-right text-[var(--text-secondary)]">
                        {row.count}
                      </td>
                      <td className="font-mono-num py-2.5 px-4 text-right text-[var(--text-secondary)]">
                        {formatPhp(row.grossSales, currencySymbol)}
                      </td>
                      <td className="font-mono-num py-2.5 px-4 text-right text-[var(--text-secondary)]">
                        {formatPhp(row.taxDue, currencySymbol)}
                      </td>
                      <td className="font-mono-num py-2.5 pl-4 text-right font-semibold text-[var(--text-primary)]">
                        {formatPhp(row.amountPaid, currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Itemized Filed Returns Table */}
        <div className="mt-7">
          <h3 className="font-display mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Confirmed Filed Returns Itemization
          </h3>
          {scopedReturns.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No filed returns to display.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Form</th>
                    <th className="py-2 px-3">Period</th>
                    <th className="py-2 px-3">Date Filed</th>
                    <th className="py-2 px-3">Confirmation No.</th>
                    <th className="py-2 px-3 text-right">Tax Due</th>
                    <th className="py-2 px-3 text-right">Credits</th>
                    <th className="py-2 pl-3 text-right">Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {scopedReturns.map((r) => (
                    <tr key={r.id}>
                      <td className="font-mono-num py-2 pr-3 font-medium text-[var(--text-primary)]">
                        {r.formCode}
                      </td>
                      <td className="py-2 px-3 text-[var(--text-secondary)]">{r.returnPeriod}</td>
                      <td className="font-mono-num py-2 px-3 text-[var(--text-secondary)]">
                        {formatDateReadable(r.dateFiled)}
                      </td>
                      <td className="font-mono-num py-2 px-3 text-[var(--text-muted)]">
                        {r.confirmationNumber}
                      </td>
                      <td className="font-mono-num py-2 px-3 text-right text-[var(--text-secondary)]">
                        {formatPhp(r.taxDue, currencySymbol)}
                      </td>
                      <td className="font-mono-num py-2 px-3 text-right text-[var(--text-muted)]">
                        {formatPhp(r.taxCredits, currencySymbol)}
                      </td>
                      <td className="font-mono-num py-2 pl-3 text-right font-medium text-[var(--text-primary)]">
                        {formatPhp(r.amountPaid, currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="print-only mt-8 border-t border-gray-300 pt-3 text-[11px] text-gray-500">
          Generated by RJSP BIR · Made by Rodney Jan S. Parian · Local SQLite Database Archive (unfiled drafts excluded).
        </div>
      </article>
    </div>
  );
}
