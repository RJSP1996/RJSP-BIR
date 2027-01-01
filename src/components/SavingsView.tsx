/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Plus, Target, Trash2, X } from 'lucide-react';
import { BIR_FORMS_CATALOG, formatDateReadable, formatPhp } from '../../shared/birForms';
import type { SavingsEntry, SavingsTarget } from '../../shared/types';
import { computeTargetProgress, type TaxSummaryStats } from '../lib/calculations';

interface SavingsViewProps {
  entries: SavingsEntry[];
  targets: SavingsTarget[];
  stats: TaxSummaryStats;
  currencySymbol: string;
  requiredForms: string[];
  onAddEntry: (payload: Omit<SavingsEntry, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onSaveTarget: (payload: {
    formCode: string;
    taxablePeriod: string;
    dueDate: string;
    targetAmount: number;
    notes?: string;
  }) => Promise<void>;
  onDeleteTarget: (id: string) => Promise<void>;
}

const ENTRY_TYPE_LABELS: Record<SavingsEntry['entryType'], string> = {
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  tax_payment: 'Tax Payment',
};

export function SavingsView({
  entries,
  targets,
  stats,
  currencySymbol,
  requiredForms,
  onAddEntry,
  onDeleteEntry,
  onSaveTarget,
  onDeleteTarget,
}: SavingsViewProps) {
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [showTargetModal, setShowTargetModal] = useState(false);

  const defaultForm = requiredForms[0] || '1701Q';

  // Entry form state
  const [entryType, setEntryType] = useState<SavingsEntry['entryType']>('deposit');
  const [formCode, setFormCode] = useState(defaultForm);
  const [taxablePeriod, setTaxablePeriod] = useState('FY 2026');
  const [amount, setAmount] = useState('');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [entryError, setEntryError] = useState<string | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);

  // Target form state
  const [tFormCode, setTFormCode] = useState(defaultForm);
  const [tPeriod, setTPeriod] = useState('Q1 2027');
  const [tDueDate, setTDueDate] = useState('2027-05-15');
  const [tAmount, setTAmount] = useState('');
  const [tNotes, setTNotes] = useState('');
  const [targetError, setTargetError] = useState<string | null>(null);
  const [savingTarget, setSavingTarget] = useState(false);

  const handleEntrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setEntryError('Enter an amount greater than zero.');
      return;
    }
    setSavingEntry(true);
    setEntryError(null);
    try {
      await onAddEntry({
        entryType,
        formCode,
        taxablePeriod: taxablePeriod.trim() || 'General',
        amount: numeric,
        entryDate,
        reference: reference.trim(),
        notes: notes.trim(),
      });
      setAmount('');
      setReference('');
      setNotes('');
      setShowEntryModal(false);
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleTargetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(tAmount);
    if (!tPeriod.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setTargetError('Enter a period and target amount greater than zero.');
      return;
    }
    setSavingTarget(true);
    setTargetError(null);
    try {
      await onSaveTarget({
        formCode: tFormCode,
        taxablePeriod: tPeriod.trim(),
        dueDate: tDueDate,
        targetAmount: numeric,
        notes: tNotes.trim(),
      });
      setTAmount('');
      setTNotes('');
      setShowTargetModal(false);
    } catch (err) {
      setTargetError(err instanceof Error ? err.message : 'Failed to save target.');
    } finally {
      setSavingTarget(false);
    }
  };

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Tax Savings Tracker
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Set aside reserves for upcoming BIR deadlines and reconcile every deposit and tax payment locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setTargetError(null);
              setShowTargetModal(true);
            }}
            className="btn-tactile flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
          >
            <Target className="h-3.5 w-3.5" />
            Add Target
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryError(null);
              setShowEntryModal(true);
            }}
            className="btn-tactile flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Log Savings Entry
          </button>
        </div>
      </div>

      {/* Savings Summary Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Available Tax Reserve</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--accent)]">
            {formatPhp(stats.currentSavingsBalance, currencySymbol)}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Total Deposits</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--text-primary)]">
            {formatPhp(stats.totalSavedDeposits, currencySymbol)}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Payments From Reserve</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--text-primary)]">
            {formatPhp(stats.totalTaxPaymentsFromSavings, currencySymbol)}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Target Coverage</div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold text-[var(--text-primary)]">
            {stats.savingsCoveragePct}%
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-input)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${stats.savingsCoveragePct}%`, backgroundColor: 'var(--accent)' }}
            />
          </div>
        </div>
      </div>

      {/* Targets Grid */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          Upcoming Filing Targets
        </h2>
        {targets.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-muted)]">
            No savings targets set yet. Add a target for your next BIR deadline to track funding progress.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {targets.map((t) => {
              const prog = computeTargetProgress(t, entries);
              return (
                <div
                  key={t.id}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">
                        {t.formCode} · {t.taxablePeriod}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {t.dueDate ? `Due ${formatDateReadable(t.dueDate)}` : 'No due date set'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTarget(t.id)}
                      aria-label={`Delete target ${t.formCode} ${t.taxablePeriod}`}
                      className="btn-tactile rounded-md p-1 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      {formatPhp(prog.saved, currencySymbol)}
                    </span>
                    <span className="font-mono-num text-[var(--text-muted)]">
                      of {formatPhp(t.targetAmount, currencySymbol)} ({prog.pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--bg-input)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${prog.pct}%`, backgroundColor: 'var(--accent)' }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Remaining: {formatPhp(prog.remaining, currencySymbol)}</span>
                  </div>
                  {t.notes && (
                    <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">{t.notes}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Savings Ledger Table */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Savings & Reserve Ledger
          </h2>
        </div>

        {entries.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No savings entries logged yet. Click &ldquo;Log Savings Entry&rdquo; to record your first reserve allocation.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">BIR Form</th>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5">Reference / Notes</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {entries.map((e) => {
                  const isDeposit = e.entryType === 'deposit';
                  return (
                    <tr key={e.id} className="hover:bg-[var(--bg-surface-hover)]">
                      <td className="font-mono-num px-5 py-3 text-[var(--text-secondary)]">
                        {formatDateReadable(e.entryDate)}
                      </td>
                      <td
                        className={`px-4 py-3 text-xs font-medium ${
                          isDeposit ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {ENTRY_TYPE_LABELS[e.entryType]}
                      </td>
                      <td className="font-mono-num px-4 py-3 font-medium text-[var(--text-primary)]">
                        {e.formCode}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{e.taxablePeriod}</td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {[e.reference, e.notes].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td
                        className={`font-mono-num px-4 py-3 text-right font-semibold ${
                          isDeposit ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {isDeposit ? '+' : '−'}
                        {formatPhp(e.amount, currencySymbol)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(e.id)}
                          aria-label={`Delete savings entry ${e.reference || e.entryDate}`}
                          className="btn-tactile rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Log Savings Entry Modal */}
      {showEntryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-entry-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setShowEntryModal(false)}
        >
          <form
            onSubmit={handleEntrySubmit}
            className="fade-enter w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 id="log-entry-title" className="font-display text-base font-semibold text-[var(--text-primary)]">
                Log Tax Savings Entry
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowEntryModal(false)}
                className="btn-tactile rounded-md p-1 text-[var(--text-muted)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {entryError && (
              <div role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {entryError}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1">
                {(['deposit', 'tax_payment', 'withdrawal'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEntryType(t)}
                    className={`btn-tactile rounded-md py-1.5 text-xs font-medium ${
                      entryType === t
                        ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {ENTRY_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sav-form" className="block text-xs text-[var(--text-secondary)]">
                    BIR Form
                  </label>
                  <select
                    id="sav-form"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {BIR_FORMS_CATALOG.map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sav-period" className="block text-xs text-[var(--text-secondary)]">
                    Taxable Period
                  </label>
                  <input
                    id="sav-period"
                    type="text"
                    required
                    value={taxablePeriod}
                    onChange={(e) => setTaxablePeriod(e.target.value)}
                    placeholder="FY 2026"
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sav-amount" className="block text-xs text-[var(--text-secondary)]">
                    Amount ({currencySymbol})
                  </label>
                  <input
                    id="sav-amount"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="sav-date" className="block text-xs text-[var(--text-secondary)]">
                    Date
                  </label>
                  <input
                    id="sav-date"
                    type="date"
                    required
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sav-ref" className="block text-xs text-[var(--text-secondary)]">
                  Reference Number
                </label>
                <input
                  id="sav-ref"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Bank / eFPS / GCash ref"
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label htmlFor="sav-notes" className="block text-xs text-[var(--text-secondary)]">
                  Notes
                </label>
                <input
                  id="sav-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEntryModal(false)}
                className="btn-tactile rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEntry}
                className="btn-tactile rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {savingEntry ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Target Modal */}
      {showTargetModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-target-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setShowTargetModal(false)}
        >
          <form
            onSubmit={handleTargetSubmit}
            className="fade-enter w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 id="add-target-title" className="font-display text-base font-semibold text-[var(--text-primary)]">
                Add Savings Target
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowTargetModal(false)}
                className="btn-tactile rounded-md p-1 text-[var(--text-muted)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {targetError && (
              <div role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {targetError}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tgt-form" className="block text-xs text-[var(--text-secondary)]">
                    BIR Form
                  </label>
                  <select
                    id="tgt-form"
                    value={tFormCode}
                    onChange={(e) => setTFormCode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {BIR_FORMS_CATALOG.map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tgt-period" className="block text-xs text-[var(--text-secondary)]">
                    Taxable Period
                  </label>
                  <input
                    id="tgt-period"
                    type="text"
                    required
                    value={tPeriod}
                    onChange={(e) => setTPeriod(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tgt-amount" className="block text-xs text-[var(--text-secondary)]">
                    Target Amount ({currencySymbol})
                  </label>
                  <input
                    id="tgt-amount"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={tAmount}
                    onChange={(e) => setTAmount(e.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="tgt-due" className="block text-xs text-[var(--text-secondary)]">
                    Due Date
                  </label>
                  <input
                    id="tgt-due"
                    type="date"
                    value={tDueDate}
                    onChange={(e) => setTDueDate(e.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="tgt-notes" className="block text-xs text-[var(--text-secondary)]">
                  Notes
                </label>
                <input
                  id="tgt-notes"
                  type="text"
                  value={tNotes}
                  onChange={(e) => setTNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTargetModal(false)}
                className="btn-tactile rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTarget}
                className="btn-tactile rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {savingTarget ? 'Saving...' : 'Save Target'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
