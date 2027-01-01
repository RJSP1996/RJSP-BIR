/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useRef, useState } from 'react';
import { Download, FileText, Paperclip, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { BIR_FORMS_CATALOG, formatDateReadable, formatPhp } from '../../shared/birForms';
import type { FiledReturn, ReturnAttachment } from '../../shared/types';
import { api } from '../lib/api';

interface ReturnsViewProps {
  filedReturns: FiledReturn[];
  currencySymbol: string;
  compactTables: boolean;
  onAddManualReturn: (payload: {
    formCode: string;
    returnPeriod: string;
    dateFiled: string;
    confirmationNumber: string;
    grossSales: number;
    taxableIncome: number;
    taxDue: number;
    taxCredits: number;
    penalties: number;
    amountPaid?: number;
    notes?: string;
  }) => Promise<void>;
  onDeleteReturn: (id: string) => Promise<void>;
  onUploadAttachment: (returnId: string, filename: string, base64: string) => Promise<void>;
  onDeleteAttachment: (attachmentId: string) => Promise<void>;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

export function ReturnsView({
  filedReturns,
  currencySymbol,
  compactTables,
  onAddManualReturn,
  onDeleteReturn,
  onUploadAttachment,
  onDeleteAttachment,
}: ReturnsViewProps) {
  const [search, setSearch] = useState('');
  const [formFilter, setFormFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [selectedReturnId, setSelectedReturnId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

  const selectedReturn = useMemo(
    () => (selectedReturnId ? filedReturns.find((r) => r.id === selectedReturnId) ?? null : null),
    [filedReturns, selectedReturnId]
  );

  // Manual verified return modal state
  const [formCode, setFormCode] = useState('1701Q');
  const [returnPeriod, setReturnPeriod] = useState('');
  const [dateFiled, setDateFiled] = useState(new Date().toISOString().slice(0, 10));
  const [confirmationNumber, setConfirmationNumber] = useState('');
  const [grossSales, setGrossSales] = useState('');
  const [taxableIncome, setTaxableIncome] = useState('');
  const [taxDue, setTaxDue] = useState('');
  const [taxCredits, setTaxCredits] = useState('');
  const [penalties, setPenalties] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const uniqueForms = useMemo(
    () => Array.from(new Set(filedReturns.map((r) => r.formCode))).sort(),
    [filedReturns]
  );

  const uniqueYears = useMemo(
    () => Array.from(new Set(filedReturns.map((r) => r.taxableYear))).sort((a, b) => b - a),
    [filedReturns]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return filedReturns.filter((r) => {
      if (formFilter !== 'all' && r.formCode !== formFilter) return false;
      if (yearFilter !== 'all' && String(r.taxableYear) !== yearFilter) return false;
      if (q) {
        const hay = `${r.formCode} ${r.returnPeriod} ${r.confirmationNumber} ${r.sourceFile} ${r.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filedReturns, formFilter, yearFilter, search]);

  const totals = useMemo(
    () => ({
      grossSales: filtered.reduce((s, r) => s + r.grossSales, 0),
      taxDue: filtered.reduce((s, r) => s + r.taxDue, 0),
      taxCredits: filtered.reduce((s, r) => s + r.taxCredits, 0),
      amountPaid: filtered.reduce((s, r) => s + r.amountPaid, 0),
    }),
    [filtered]
  );

  const resetModal = () => {
    setReturnPeriod('');
    setConfirmationNumber('');
    setGrossSales('');
    setTaxableIncome('');
    setTaxDue('');
    setTaxCredits('');
    setPenalties('');
    setNotes('');
    setFormError(null);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnPeriod.trim() || !dateFiled.trim() || !confirmationNumber.trim()) {
      setFormError('Return period, date filed, and confirmation number are required.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await onAddManualReturn({
        formCode,
        returnPeriod: returnPeriod.trim(),
        dateFiled,
        confirmationNumber: confirmationNumber.trim(),
        grossSales: Number(grossSales) || 0,
        taxableIncome: Number(taxableIncome) || 0,
        taxDue: Number(taxDue) || 0,
        taxCredits: Number(taxCredits) || 0,
        penalties: Number(penalties) || 0,
        notes: notes.trim(),
      });
      resetModal();
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save filed return.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAttachmentPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedReturn) return;
    setAttachmentError(null);

    if (file.size > 10 * 1024 * 1024) {
      setAttachmentError('File exceeds the 10 MB size limit.');
      return;
    }

    setAttachmentBusy(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });
      await onUploadAttachment(selectedReturn.id, file.name, base64);
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Failed to attach file.');
    } finally {
      setAttachmentBusy(false);
    }
  };

  const handleDownloadAttachment = async (att: ReturnAttachment) => {
    setAttachmentError(null);
    try {
      await api.downloadAttachment(att);
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Failed to download attachment.');
    }
  };

  const cellPad = compactTables ? 'py-2' : 'py-3';

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Filed Returns
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Displays verified submitted returns only. Unfiled eBIRForms drafts are automatically excluded during scanning.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetModal();
            setShowAddModal(true);
          }}
          className="btn-tactile flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          Record Filed Return
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search form, period, or confirmation no..."
            aria-label="Search filed returns"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by BIR form"
            value={formFilter}
            onChange={(e) => setFormFilter(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="all">All Forms</option>
            {uniqueForms.map((code) => (
              <option key={code} value={code}>
                BIR {code}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by taxable year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="font-mono-num rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="all">All Years</option>
            {uniqueYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ledger Table */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-[var(--text-secondary)]">No matching filed returns found.</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Adjust your filters, sync an eBIRForms directory, or record a confirmed filing.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="px-5 py-2.5">Form</th>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5">Date Filed</th>
                  <th className="px-4 py-2.5">Confirmation No.</th>
                  <th className="px-4 py-2.5 text-right">Gross Sales</th>
                  <th className="px-4 py-2.5 text-right">Tax Due</th>
                  <th className="px-4 py-2.5 text-right">Credits</th>
                  <th className="px-4 py-2.5 text-right">Amount Paid</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((r) => {
                  const attCount = r.attachments?.length ?? 0;
                  return (
                  <tr
                    key={r.id}
                    onClick={() => {
                      setAttachmentError(null);
                      setSelectedReturnId(r.id);
                    }}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                  >
                    <td className={`font-mono-num px-5 font-semibold text-[var(--text-primary)] ${cellPad}`}>
                      <span className="inline-flex items-center gap-1.5">
                        {r.formCode}
                        {attCount > 0 && (
                          <span
                            title={`${attCount} attached receipt/confirmation file(s)`}
                            className="inline-flex items-center gap-0.5 text-[11px] font-normal text-[var(--accent)]"
                          >
                            <Paperclip className="h-3 w-3" />
                            {attCount}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className={`px-4 text-[var(--text-secondary)] ${cellPad}`}>{r.returnPeriod}</td>
                    <td className={`font-mono-num px-4 text-[var(--text-secondary)] ${cellPad}`}>
                      {formatDateReadable(r.dateFiled)}
                    </td>
                    <td className={`font-mono-num px-4 text-xs text-[var(--text-muted)] ${cellPad}`}>
                      {r.confirmationNumber}
                    </td>
                    <td className={`font-mono-num px-4 text-right text-[var(--text-secondary)] ${cellPad}`}>
                      {formatPhp(r.grossSales, currencySymbol)}
                    </td>
                    <td className={`font-mono-num px-4 text-right text-[var(--text-secondary)] ${cellPad}`}>
                      {formatPhp(r.taxDue, currencySymbol)}
                    </td>
                    <td className={`font-mono-num px-4 text-right text-[var(--text-muted)] ${cellPad}`}>
                      {formatPhp(r.taxCredits, currencySymbol)}
                    </td>
                    <td className={`font-mono-num px-4 text-right font-semibold text-[var(--text-primary)] ${cellPad}`}>
                      {formatPhp(r.amountPaid, currencySymbol)}
                    </td>
                    <td
                      className={`px-4 text-right ${cellPad}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {confirmDeleteId === r.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteReturn(r.id);
                              setConfirmDeleteId(null);
                              if (selectedReturnId === r.id) setSelectedReturnId(null);
                            }}
                            className="rounded px-2 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/20"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(r.id)}
                          aria-label={`Delete filed return ${r.formCode} ${r.returnPeriod}`}
                          className="btn-tactile rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-[var(--border-strong)] bg-[var(--bg-input)] text-xs font-semibold text-[var(--text-primary)]">
                  <td colSpan={4} className="px-5 py-3">
                    Total ({filtered.length} filed return{filtered.length === 1 ? '' : 's'})
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right">
                    {formatPhp(totals.grossSales, currencySymbol)}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right">
                    {formatPhp(totals.taxDue, currencySymbol)}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-[var(--text-secondary)]">
                    {formatPhp(totals.taxCredits, currencySymbol)}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-[var(--accent)]">
                    {formatPhp(totals.amountPaid, currencySymbol)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Selected Return Detail Panel */}
      {selectedReturn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setSelectedReturnId(null)}
        >
          <div
            className="fade-enter max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <div>
                <h2
                  id="return-detail-title"
                  className="font-display text-lg font-semibold text-[var(--text-primary)]"
                >
                  BIR Form {selectedReturn.formCode} · {selectedReturn.returnPeriod}
                </h2>
                <p className="font-mono-num mt-0.5 text-xs text-[var(--text-muted)]">
                  Confirmation: {selectedReturn.confirmationNumber}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close return details"
                onClick={() => setSelectedReturnId(null)}
                className="btn-tactile rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <dt className="text-[var(--text-muted)]">Taxpayer</dt>
                <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {selectedReturn.taxpayerName}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">TIN / Branch</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  {selectedReturn.tin}-{selectedReturn.branchCode}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Date Filed</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  {formatDateReadable(selectedReturn.dateFiled)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Period End Date</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  {formatDateReadable(selectedReturn.periodEndDate)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Gross Sales</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  {formatPhp(selectedReturn.grossSales, currencySymbol)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Taxable Income</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  {formatPhp(selectedReturn.taxableIncome, currencySymbol)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Tax Due</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  {formatPhp(selectedReturn.taxDue, currencySymbol)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Tax Credits</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  {formatPhp(selectedReturn.taxCredits, currencySymbol)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Penalties</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  {formatPhp(selectedReturn.penalties, currencySymbol)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Amount Paid</dt>
                <dd className="font-mono-num mt-0.5 text-sm font-semibold text-[var(--accent)]">
                  {formatPhp(selectedReturn.amountPaid, currencySymbol)}
                </dd>
              </div>
              <div className="col-span-2 border-t border-[var(--border-subtle)] pt-3">
                <dt className="text-[var(--text-muted)]">Source File</dt>
                <dd className="font-mono-num mt-0.5 break-all text-[11px] text-[var(--text-secondary)]">
                  {selectedReturn.sourceFile} ({selectedReturn.formVersion})
                </dd>
              </div>
              {selectedReturn.notes && (
                <div className="col-span-2">
                  <dt className="text-[var(--text-muted)]">Notes</dt>
                  <dd className="mt-0.5 text-[var(--text-secondary)]">{selectedReturn.notes}</dd>
                </div>
              )}
            </dl>

            {/* Attachments: PDF Receipts & Email Confirmations */}
            <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Receipts & Email Confirmations
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    PDF, PNG, JPG, EML, MSG, or TXT (max 10 MB)
                  </p>
                </div>
                <input
                  ref={attachmentInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.eml,.msg,.txt"
                  onChange={handleAttachmentPick}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={attachmentBusy}
                  data-testid="attach-receipt-button"
                  onClick={() => attachmentInputRef.current?.click()}
                  className="btn-tactile flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-60 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {attachmentBusy ? 'Uploading...' : 'Attach File'}
                </button>
              </div>

              {attachmentError && (
                <div role="alert" className="mt-2 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-[11px] text-red-300">
                  {attachmentError}
                </div>
              )}

              {(selectedReturn.attachments?.length ?? 0) === 0 ? (
                <div className="mt-3 rounded-lg border border-dashed border-[var(--border-subtle)] px-3 py-4 text-center text-[11px] text-[var(--text-muted)]">
                  No PDF receipts or email confirmations attached yet.
                </div>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {(selectedReturn.attachments ?? []).map((att) => (
                    <li
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--text-primary)]">
                            {att.filename}
                          </div>
                          <div className="font-mono-num text-[10.5px] text-[var(--text-muted)]">
                            {formatFileSize(att.sizeBytes)} · {formatDateReadable(att.uploadedAt.slice(0, 10))}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Download ${att.filename}`}
                          onClick={() => handleDownloadAttachment(att)}
                          className="btn-tactile rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={attachmentBusy}
                          aria-label={`Remove ${att.filename}`}
                          onClick={async () => {
                            setAttachmentBusy(true);
                            setAttachmentError(null);
                            try {
                              await onDeleteAttachment(att.id);
                            } catch (err) {
                              setAttachmentError(err instanceof Error ? err.message : 'Failed to remove attachment.');
                            } finally {
                              setAttachmentBusy(false);
                            }
                          }}
                          className="btn-tactile rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual Verified Return Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-return-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={handleManualSubmit}
            className="fade-enter w-full max-w-lg rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5">
              <div>
                <h2 id="add-return-title" className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Record Verified Filed Return
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Requires an eBIRForms / eFPS confirmation number and filing date.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAddModal(false)}
                className="btn-tactile rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {formError}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ret-form" className="block text-xs text-[var(--text-secondary)]">
                  BIR Form
                </label>
                <select
                  id="ret-form"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  {BIR_FORMS_CATALOG.map((f) => (
                    <option key={f.code} value={f.code}>
                      {f.code} — {f.shortTitle}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ret-period" className="block text-xs text-[var(--text-secondary)]">
                  Return Period
                </label>
                <input
                  id="ret-period"
                  type="text"
                  required
                  value={returnPeriod}
                  onChange={(e) => setReturnPeriod(e.target.value)}
                  placeholder="e.g., Q4 2026 or FY 2026"
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="ret-date" className="block text-xs text-[var(--text-secondary)]">
                  Date Filed
                </label>
                <input
                  id="ret-date"
                  type="date"
                  required
                  value={dateFiled}
                  onChange={(e) => setDateFiled(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="ret-confirm" className="block text-xs text-[var(--text-secondary)]">
                  BIR Confirmation No.
                </label>
                <input
                  id="ret-confirm"
                  type="text"
                  required
                  value={confirmationNumber}
                  onChange={(e) => setConfirmationNumber(e.target.value)}
                  placeholder="eBIR-20270120-..."
                  className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="ret-gross" className="block text-xs text-[var(--text-secondary)]">
                  Gross Sales ({currencySymbol})
                </label>
                <input
                  id="ret-gross"
                  type="number"
                  step="0.01"
                  min="0"
                  value={grossSales}
                  onChange={(e) => setGrossSales(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="ret-taxable" className="block text-xs text-[var(--text-secondary)]">
                  Taxable Income ({currencySymbol})
                </label>
                <input
                  id="ret-taxable"
                  type="number"
                  step="0.01"
                  min="0"
                  value={taxableIncome}
                  onChange={(e) => setTaxableIncome(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="ret-due" className="block text-xs text-[var(--text-secondary)]">
                  Tax Due ({currencySymbol})
                </label>
                <input
                  id="ret-due"
                  type="number"
                  step="0.01"
                  min="0"
                  value={taxDue}
                  onChange={(e) => setTaxDue(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="ret-credits" className="block text-xs text-[var(--text-secondary)]">
                  Tax Credits ({currencySymbol})
                </label>
                <input
                  id="ret-credits"
                  type="number"
                  step="0.01"
                  min="0"
                  value={taxCredits}
                  onChange={(e) => setTaxCredits(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="ret-penalties" className="block text-xs text-[var(--text-secondary)]">
                  Penalties ({currencySymbol})
                </label>
                <input
                  id="ret-penalties"
                  type="number"
                  step="0.01"
                  min="0"
                  value={penalties}
                  onChange={(e) => setPenalties(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="ret-notes" className="block text-xs text-[var(--text-secondary)]">
                  Notes
                </label>
                <input
                  id="ret-notes"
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
                onClick={() => setShowAddModal(false)}
                className="btn-tactile rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-tactile rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {submitting ? 'Saving...' : 'Save Filed Return'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
