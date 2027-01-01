/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AlertTriangle, FileText, FolderX, Loader2, ShieldAlert, Trash2, X } from 'lucide-react';
import { formatTin } from '../../shared/birForms';
import type { ProfileDeletePreview } from '../../shared/types';
import { api } from '../lib/api';

interface DeleteProfileDialogProps {
  profileId: number;
  profileName: string;
  onCancel: () => void;
  onConfirmDelete: (profileId: number, deleteEbirFiles: boolean) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileKindLabel(kind: ProfileDeletePreview['ebirFiles'][number]['kind']): string {
  switch (kind) {
    case 'profile_entry':
      return 'Remove entry from shared XML';
    case 'profile_file':
      return 'Delete profile file';
    default:
      return 'Delete return XML';
  }
}

export function DeleteProfileDialog({
  profileId,
  profileName,
  onCancel,
  onConfirmDelete,
}: DeleteProfileDialogProps) {
  const [preview, setPreview] = useState<ProfileDeletePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteEbirFiles, setDeleteEbirFiles] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getProfileDeletePreview(profileId)
      .then((res) => {
        if (cancelled) return;
        setPreview(res);
        setDeleteEbirFiles(res.ebirFiles.length > 0);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to scan related profile files.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const handleConfirm = async () => {
    if (deleting || loading || !preview) return;
    setDeleting(true);
    setError(null);
    try {
      await onConfirmDelete(profileId, deleteEbirFiles && preview.ebirFiles.length > 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete taxpayer profile.');
      setDeleting(false);
    }
  };

  const displayName = preview?.fullName || profileName || 'Untitled Profile';
  const totalDbRecords = preview
    ? preview.dbCounts.filedReturns +
      preview.dbCounts.attachments +
      preview.dbCounts.savingsEntries +
      preview.dbCounts.savingsTargets +
      preview.dbCounts.scanLogs
    : 0;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-profile-dialog-title"
    >
      <div className="fade-enter flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-red-500/35 bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/15 text-red-400">
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2
                id="delete-profile-dialog-title"
                className="font-display text-base font-semibold text-[var(--text-primary)]"
              >
                Permanently Delete Taxpayer Profile
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Review the exact database records and eBIRForms files that will be affected. This cannot be undone.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            aria-label="Close delete confirmation"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              Scanning local database and eBIRForms directories...
            </div>
          ) : error && !preview ? (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3.5 text-red-200">
              {error}
            </div>
          ) : preview ? (
            <>
              {/* Profile Identity */}
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
                <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  {displayName}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                  {preview.tradeName && (
                    <>
                      <span className="text-[var(--text-secondary)]">{preview.tradeName}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="font-mono-num">
                    {preview.tin ? `TIN ${formatTin(preview.tin, preview.branchCode)}` : 'No TIN set'}
                  </span>
                </div>
                {preview.isLastProfile && (
                  <p className="mt-2 rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                    This is the only recorded profile. Deleting it permanently removes all records and selected files, then initializes a fresh blank profile slot.
                  </p>
                )}
              </div>

              {/* Local SQLite Records */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Local App Database ({totalDbRecords} record{totalDbRecords === 1 ? '' : 's'})
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2">
                    <div className="text-[10.5px] text-[var(--text-muted)]">Filed Returns</div>
                    <div className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">
                      {preview.dbCounts.filedReturns}
                    </div>
                  </div>
                  <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2">
                    <div className="text-[10.5px] text-[var(--text-muted)]">Attachments</div>
                    <div className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">
                      {preview.dbCounts.attachments}
                    </div>
                  </div>
                  <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2">
                    <div className="text-[10.5px] text-[var(--text-muted)]">Savings / Targets</div>
                    <div className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">
                      {preview.dbCounts.savingsEntries + preview.dbCounts.savingsTargets}
                    </div>
                  </div>
                </div>
                {preview.attachmentFiles.length > 0 && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {preview.attachmentFiles.filter((a) => a.existsOnDisk).length} attachment file(s) will be permanently removed from local disk storage.
                  </p>
                )}
              </div>

              {/* Real eBIRForms Profiles & Related Files */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    eBIRForms Profiles & Related Files ({preview.ebirFiles.length} found)
                  </span>
                </div>

                {preview.ebirFiles.length > 0 ? (
                  <>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-100">
                      <input
                        type="checkbox"
                        checked={deleteEbirFiles}
                        onChange={(e) => setDeleteEbirFiles(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-red-500"
                      />
                      <span>
                        <span className="block font-semibold">
                          Also delete / remove matching eBIRForms profile entries and XML files on disk
                        </span>
                        <span className="mt-0.5 block text-[11px] text-red-200/80">
                          Dedicated taxpayer files will be unlinked from disk. Shared multi-taxpayer profile XML files will have only this TIN&apos;s entry removed, leaving other taxpayers untouched.
                        </span>
                      </span>
                    </label>

                    <ul className="max-h-44 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-input)]">
                      {preview.ebirFiles.map((f) => (
                        <li key={f.path} className="flex items-start justify-between gap-3 px-3 py-2">
                          <div className="flex min-w-0 items-start gap-2">
                            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                            <div className="min-w-0">
                              <div className="truncate font-mono-num text-[11.5px] font-medium text-[var(--text-primary)]">
                                {f.filename}
                              </div>
                              <div className="truncate font-mono-num text-[10px] text-[var(--text-muted)]" title={f.path}>
                                {f.path}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div
                              className={`text-[10.5px] font-medium ${
                                f.kind === 'profile_entry' ? 'text-amber-300' : 'text-red-300'
                              }`}
                            >
                              {fileKindLabel(f.kind)}
                            </div>
                            <div className="font-mono-num text-[10px] text-[var(--text-muted)]">
                              {formatBytes(f.sizeBytes)}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 text-[11.5px] text-[var(--text-secondary)]">
                    <FolderX className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="space-y-1">
                      <p>{preview.note || 'No matching eBIRForms profile or XML files were found on disk.'}</p>
                      {preview.ebirDirectory && (
                        <p className="font-mono-num text-[10.5px] text-[var(--text-muted)]">
                          Configured folder: {preview.ebirDirectory} ({preview.ebirDirectoryExists ? 'accessible' : 'not found'})
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {preview.skippedProtectedCount > 0 && (
                  <div className="flex items-start gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-[11px] text-[var(--text-primary)]">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    <span>
                      {preview.skippedProtectedCount} file(s) were automatically protected because they reference another taxpayer profile&apos;s TIN.
                    </span>
                  </div>
                )}
              </div>

              {error && (
                <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200">
                  {error}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-5 py-3.5">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="btn-tactile rounded-lg border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-delete-profile-btn"
            disabled={loading || deleting || !preview}
            onClick={() => void handleConfirm()}
            className="btn-tactile flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {deleting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="h-3.5 w-3.5" />
                Delete Permanently
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
