/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { FolderOpen, RefreshCw, Trash2, Upload } from 'lucide-react';
import type { DetectedDirectory, ScanLogEntry, TaxpayerProfile } from '../../shared/types';
import { getDesktopBridge } from '../lib/api';

const QUICK_INSTALL_PATHS = [
  'C:\\eBIRForms',
  'C:\\eBIRForms\\IAF_RDO_Copy',
  'C:\\Program Files (x86)\\eBIRForms',
  'D:\\eBIRForms',
];

interface SyncViewProps {
  profile: TaxpayerProfile;
  detectedDirectories: DetectedDirectory[];
  scanLogs: ScanLogEntry[];
  isSyncing: boolean;
  onSyncDirectory: (dir?: string) => Promise<void>;
  onUploadXmlFiles: (files: { filename: string; content: string }[]) => Promise<void>;
  onClearAllData: () => Promise<void>;
}

const TRIGGER_LABELS: Record<ScanLogEntry['trigger'], string> = {
  startup: 'Startup',
  manual: 'Manual Scan',
  profile_update: 'Profile Auto-Sync',
  auto_watch: 'Folder Watcher',
  upload: 'XML Upload',
  sample_seed: 'Sample Load',
};

export function SyncView({
  profile,
  detectedDirectories,
  scanLogs,
  isSyncing,
  onSyncDirectory,
  onUploadXmlFiles,
  onClearAllData,
}: SyncViewProps) {
  const [directoryInput, setDirectoryInput] = useState(profile.ebirDirectory);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const bridge = getDesktopBridge();

  useEffect(() => {
    setDirectoryInput(profile.ebirDirectory);
  }, [profile.ebirDirectory]);

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
  }, []);

  const handleBrowse = async () => {
    if (bridge) {
      const picked = await bridge.selectFolder();
      if (picked) {
        setDirectoryInput(picked);
        await onSyncDirectory(picked);
      }
      return;
    }
    // Web Preview fallback: real browser folder chooser to scan local eBIRForms installation folder
    folderInputRef.current?.click();
  };

  const handleFolderPickedInBrowser = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      const allFiles = Array.from(fileList);
      const firstRel = (allFiles[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      const rootFolder = firstRel.split('/')[0] || 'eBIRForms';
      setDirectoryInput(rootFolder);

      const payloads: { filename: string; content: string }[] = [];
      for (const file of allFiles) {
        const lower = file.name.toLowerCase();
        if (!lower.endsWith('.xml') && !lower.endsWith('.ebir')) continue;
        const text = await file.text();
        payloads.push({ filename: file.name, content: text });
      }
      if (payloads.length > 0) {
        await onUploadXmlFiles(payloads);
      } else {
        await onSyncDirectory(rootFolder);
      }
    } finally {
      setUploading(false);
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      const payloads: { filename: string; content: string }[] = [];
      for (const file of Array.from(fileList)) {
        const lower = file.name.toLowerCase();
        if (!lower.endsWith('.xml') && !lower.endsWith('.ebir')) continue;
        const text = await file.text();
        payloads.push({ filename: file.name, content: text });
      }
      if (payloads.length > 0) {
        await onUploadXmlFiles(payloads);
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            eBIRForms Auto-Sync
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Automatically detects and parses submitted eBIRForms XML returns while excluding unfiled drafts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSyncDirectory(directoryInput.trim() || undefined)}
          disabled={isSyncing}
          className="btn-tactile flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Scanning...' : 'Scan & Sync Now'}
        </button>
      </div>

      {/* Directory Path Control */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          eBIRForms Installation Directory
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Choose where the eBIRForms program is installed (for example <span className="font-mono-num">C:\eBIRForms</span> or <span className="font-mono-num">D:\eBIRForms</span>). Subfolders such as <span className="font-mono-num">IAF_RDO_Copy</span> and <span className="font-mono-num">saves</span> are scanned automatically.
        </p>

        <input
          ref={folderInputRef}
          type="file"
          multiple
          onChange={(e) => handleFolderPickedInBrowser(e.target.files)}
          className="hidden"
          aria-hidden="true"
        />

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            aria-label="eBIRForms installation directory path"
            value={directoryInput}
            onChange={(e) => setDirectoryInput(e.target.value)}
            placeholder="C:\eBIRForms"
            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 font-mono-num text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleBrowse}
            disabled={uploading || isSyncing}
            data-testid="sync-choose-folder-btn"
            className="btn-tactile flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-hover)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
            Choose Folder
          </button>
          <button
            type="button"
            onClick={() => onSyncDirectory(directoryInput.trim())}
            disabled={isSyncing}
            className="btn-tactile rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-hover)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            Save & Scan
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-muted)]">
          <span>Common paths:</span>
          {QUICK_INSTALL_PATHS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDirectoryInput(preset)}
              className="btn-tactile font-mono-num rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {preset}
            </button>
          ))}
        </div>

        {/* Auto-detected directories */}
        <div className="mt-4">
          <div className="mb-2 text-[11px] font-medium text-[var(--text-muted)]">
            Detected eBIRForms Locations
          </div>
          <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)]">
            {detectedDirectories.map((d) => (
              <div
                key={d.path}
                className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)]">{d.label}</div>
                  <div className="font-mono-num truncate text-[11px] text-[var(--text-muted)]">
                    {d.path}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                    {d.exists ? `${d.xmlCount} XML file(s)` : 'Not found'}
                  </span>
                  {d.exists && (
                    <button
                      type="button"
                      onClick={() => {
                        setDirectoryInput(d.path);
                        onSyncDirectory(d.path);
                      }}
                      className="btn-tactile text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
                    >
                      Use & Scan
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Direct XML Upload Dropzone */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          Import eBIRForms XML Files Directly
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Drag and drop or select one or more <span className="font-mono-num">.xml</span> / <span className="font-mono-num">.ebir</span> files. Unfiled drafts are strictly filtered out and never stored as filed returns.
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFilesSelected(e.dataTransfer.files);
          }}
          className={`mt-3 flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors ${
            dragActive
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-input)]'
          }`}
        >
          <Upload className="h-6 w-6 text-[var(--text-muted)]" />
          <p className="mt-2 text-xs font-medium text-[var(--text-primary)]">
            {uploading ? 'Parsing XML files...' : 'Drop eBIRForms XML returns here'}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Supports 1701Q, 1701A, 1701, 2551Q, 2550Q, 0619-E, 1601-EQ, 1601-C, 1604-E/C, 1702Q/RT
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".xml,.ebir,application/xml,text/xml"
            onChange={(e) => handleFilesSelected(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="btn-tactile mt-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-60"
          >
            Choose XML Files
          </button>
        </div>
      </section>

      {/* Scan History Log */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Sync History
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Audit trail of scanned files, imported filings, and excluded unfiled drafts
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAllData();
                    setConfirmClear(false);
                  }}
                  className="btn-tactile rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-xs text-[var(--text-muted)] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="btn-tactile flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-red-500/40 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Reset Local Data
              </button>
            )}
          </div>
        </div>

        {scanLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No scans recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="px-5 py-2.5">Scanned At</th>
                  <th className="px-4 py-2.5">Trigger</th>
                  <th className="px-4 py-2.5 text-right">Files</th>
                  <th className="px-4 py-2.5 text-right">Filed Synced</th>
                  <th className="px-4 py-2.5 text-right">Drafts Excluded</th>
                  <th className="px-5 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {scanLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-surface-hover)]">
                    <td className="font-mono-num px-5 py-3 text-[var(--text-secondary)] whitespace-nowrap">
                      {new Date(log.scannedAt).toLocaleString('en-PH', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-primary)] whitespace-nowrap">
                      {TRIGGER_LABELS[log.trigger]}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-[var(--text-secondary)]">
                      {log.totalFilesFound}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right font-medium text-[var(--accent)]">
                      {log.filedImported + log.filedUpdated}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-amber-400">
                      {log.draftsExcluded}
                    </td>
                    <td className="px-5 py-3 text-[var(--text-muted)]">{log.message}</td>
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
