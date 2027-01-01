/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Download, Loader2, RefreshCw, Upload } from 'lucide-react';
import type { BootstrapPayload, DetectedEbirProfileFormat } from '../../shared/types';
import { api } from '../lib/api';

interface EbirProfileFormatCardProps {
  ebirDirectory: string;
  onProfilesImported: (bootstrap: BootstrapPayload, summary: string) => void;
  onFeedback?: (kind: 'success' | 'error', text: string) => void;
}

const FORMAT_LABELS: Record<NonNullable<DetectedEbirProfileFormat['format']>, string> = {
  ebir_div_xml: 'eBIRForms Profile XML',
  xml_shared: 'Shared XML Registry',
  xml_single: 'Single-Taxpayer XML',
  json: 'JSON Profile File',
  key_value: 'Key=Value (.ini / .cfg)',
  delimited: 'Delimited Table (CSV/TSV/Pipe)',
};

const TIN_STYLE_LABELS: Record<DetectedEbirProfileFormat['tinStyle'], string> = {
  hyphenated: '000-000-000',
  compact: '000000000',
  with_branch: '00000000000000',
};

export function EbirProfileFormatCard({
  ebirDirectory,
  onProfilesImported,
  onFeedback,
}: EbirProfileFormatCardProps) {
  const [format, setFormat] = useState<DetectedEbirProfileFormat | null>(null);
  const [scanning, setScanning] = useState(false);
  const [busyAction, setBusyAction] = useState<'import' | 'write' | null>(null);
  const [status, setStatus] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const scanFormat = useCallback(async () => {
    setScanning(true);
    setStatus(null);
    try {
      const res = await api.getEbirProfileFormat(ebirDirectory || undefined);
      setFormat(res.format);
    } catch (err) {
      setStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to scan eBIRForms profile format.',
      });
    } finally {
      setScanning(false);
    }
  }, [ebirDirectory]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void scanFormat();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [scanFormat]);

  const handleImport = async () => {
    if (busyAction || !format?.detected) return;
    setBusyAction('import');
    setStatus(null);
    try {
      const res = await api.importEbirProfiles(ebirDirectory || undefined);
      setFormat(res.format);
      const msg = `Imported ${res.imported} new profile(s) and updated ${res.updated} matching profile(s) from ${res.format.sourceFilename || 'eBIRForms'}.`;
      setStatus({ kind: 'info', text: msg });
      onProfilesImported(res.bootstrap, msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import eBIRForms profiles.';
      setStatus({ kind: 'error', text: msg });
      onFeedback?.('error', msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleWrite = async () => {
    if (busyAction || !format?.detected) return;
    setBusyAction('write');
    setStatus(null);
    try {
      const res = await api.writeEbirProfile(ebirDirectory || undefined);
      setFormat(res.format);
      const msg = `${res.action === 'appended' ? 'Appended' : res.action === 'updated' ? 'Updated' : 'Created'} profile in ${res.path} using detected eBIRForms format.`;
      setStatus({ kind: 'info', text: msg });
      onFeedback?.('success', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to write profile file.';
      setStatus({ kind: 'error', text: msg });
      onFeedback?.('error', msg);
    } finally {
      setBusyAction(null);
    }
  };

  const mappedEntries = format ? Object.entries(format.fieldMap).filter(([, v]) => Boolean(v)) : [];

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-4 space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Auto-Detected eBIRForms Profile Format
            </h3>
            {format && (
              <span
                className={`font-mono-num text-[10.5px] font-medium ${
                  format.detected ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {format.detected && format.format ? FORMAT_LABELS[format.format] : 'Not detected'}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] leading-snug">
            {format?.notes || 'Automatically inspects your eBIRForms folder and adapts tag names, TIN format, indentation, and line endings.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={scanning || Boolean(busyAction)}
            onClick={() => void scanFormat()}
            className="btn-tactile flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-60"
          >
            {scanning ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            Scan Format
          </button>

          <button
            type="button"
            disabled={!format?.detected || format.sampleProfilesFound === 0 || Boolean(busyAction)}
            onClick={() => void handleImport()}
            className="btn-tactile flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-50"
          >
            {busyAction === 'import' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
            Import ({format?.sampleProfilesFound ?? 0})
          </button>

          <button
            type="button"
            disabled={!format?.detected || Boolean(busyAction)}
            onClick={() => void handleWrite()}
            className="btn-tactile flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
          >
            {busyAction === 'write' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
            Sync to File
          </button>
        </div>
      </div>

      {format?.detected && (
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3 text-[11px]">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
            <div>
              <div className="text-[var(--text-muted)]">Source File</div>
              <div className="font-mono-num truncate text-[var(--text-primary)]" title={format.sourcePath ?? ''}>
                {format.sourceFilename}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">TIN Format</div>
              <div className="font-mono-num text-[var(--text-primary)]">
                {TIN_STYLE_LABELS[format.tinStyle]}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Container / Entry</div>
              <div className="font-mono-num text-[var(--text-primary)]">
                {format.format === 'ebir_div_xml'
                  ? '<div>key=val</div>'
                  : format.containerTag && format.entryTag
                    ? `<${format.containerTag}> / <${format.entryTag}>`
                    : format.delimiter
                      ? `Delimiter "${format.delimiter === '\t' ? '\\t' : format.delimiter}"`
                      : 'Flat object'}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Line Ending</div>
              <div className="font-mono-num text-[var(--text-primary)]">
                {format.lineEnding === '\r\n' ? 'CRLF (Windows)' : 'LF (Unix)'}
              </div>
            </div>
          </div>

          {mappedEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[10.5px] text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text-secondary)]">Adapted fields:</span>
              {mappedEntries.map(([canonical, rawKey]) => (
                <span key={canonical} className="font-mono-num">
                  {rawKey}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {status && (
        <div
          role={status.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-3 py-2 text-[11px] ${
            status.kind === 'error'
              ? 'border-red-500/40 bg-red-500/10 text-red-200'
              : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
          }`}
        >
          {status.text}
        </div>
      )}
    </div>
  );
}
