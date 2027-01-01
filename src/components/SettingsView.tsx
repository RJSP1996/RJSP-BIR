/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Bell, Check, Download, FileJson, MonitorCog, Package, Power, Upload } from 'lucide-react';
import type { AccentTheme, AppSettings } from '../../shared/types';
import { api, getDesktopBridge } from '../lib/api';

interface SettingsViewProps {
  settings: AppSettings;
  dbPath: string;
  platform: string;
  isWebPreview: boolean;
  isDownloadingKit: boolean;
  onDownloadBuildKit: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRestoreBackup: (backupObject: unknown) => Promise<void>;
  onTestNotification: () => Promise<void>;
}

const ACCENT_OPTIONS: { id: AccentTheme; label: string; swatch: string; note: string }[] = [
  { id: 'emerald', label: 'Emerald Teal', swatch: '#10b981', note: 'Balanced financial green' },
  { id: 'steel', label: 'Steel Blue', swatch: '#3b82f6', note: 'Classic enterprise blue' },
  { id: 'amber', label: 'Warm Amber', swatch: '#d97706', note: 'High-contrast warm gold' },
  { id: 'slate', label: 'Silver Slate', swatch: '#94a3b8', note: 'Minimalist monochrome' },
];

export function SettingsView({
  settings,
  dbPath,
  platform,
  isWebPreview,
  isDownloadingKit,
  onDownloadBuildKit,
  onUpdateSettings,
  onRestoreBackup,
  onTestNotification,
}: SettingsViewProps) {
  const [kitInfo, setKitInfo] = useState<{ available: boolean; sizeBytes: number } | null>(null);
  const [restoreConfirm, setRestoreConfirm] = useState<{ filename: string; payload: unknown } | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const desktopBridge = getDesktopBridge();

  useEffect(() => {
    if (!isWebPreview) return;
    let active = true;
    api
      .getBuildKitInfo()
      .then((info) => {
        if (active) setKitInfo({ available: info.available, sizeBytes: info.sizeBytes });
      })
      .catch(() => {
        if (active) setKitInfo(null);
      });
    return () => {
      active = false;
    };
  }, [isWebPreview]);

  const formatSize = (bytes: number) => {
    if (bytes <= 0) return 'Generated on download';
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.round(bytes / 1024)} KB`;
  };

  return (
    <div className="fade-enter space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Application Settings
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Customize accent colors, table density, and inspect your local SQLite storage details.
        </p>
      </div>

      {/* Accent Color Switcher */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          Accent Color
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          All surfaces stay modern charcoal dark grey. Changes apply immediately and persist locally.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ACCENT_OPTIONS.map((opt) => {
            const active = settings.accentTheme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateSettings({ accentTheme: opt.id })}
                className={`btn-tactile flex items-center justify-between gap-3 rounded-lg border p-3.5 text-left ${
                  active
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-5 w-5 shrink-0 rounded-md"
                    style={{ backgroundColor: opt.swatch }}
                  />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">{opt.note}</div>
                  </div>
                </div>
                {active && <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Display & Currency */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="font-display mb-4 text-base font-semibold text-[var(--text-primary)]">
          Display Preferences
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5">
            <input
              type="checkbox"
              checked={settings.compactTables}
              onChange={(e) => onUpdateSettings({ compactTables: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="text-xs">
              <span className="block font-medium text-[var(--text-primary)]">
                Compact data table rows
              </span>
              <span className="mt-0.5 block text-[var(--text-muted)]">
                Reduces row padding inside the Filed Returns ledger to fit more records on screen.
              </span>
            </span>
          </label>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5">
            <label htmlFor="setting-currency" className="block text-xs font-medium text-[var(--text-primary)]">
              Currency Symbol
            </label>
            <select
              id="setting-currency"
              value={settings.currencySymbol}
              onChange={(e) => onUpdateSettings({ currencySymbol: e.target.value })}
              className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-num text-xs text-[var(--text-primary)]"
            >
              <option value="₱">₱ (Philippine Peso)</option>
              <option value="PHP ">PHP (ISO Code)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Deadline Notifications */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              data-testid="settings-notifications-toggle"
              checked={settings.deadlineNotificationsEnabled}
              onChange={(e) => onUpdateSettings({ deadlineNotificationsEnabled: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="text-xs">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                Deadline Reminder Notifications
              </span>
              <span className="mt-0.5 block text-[var(--text-muted)]">
                Shows native Windows toast notifications (or browser alerts in Web Preview) once per day when BIR filings are overdue or due within 14 days.
              </span>
            </span>
          </label>
          <button
            type="button"
            onClick={() => onTestNotification()}
            className="btn-tactile flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
          >
            <Bell className="h-3.5 w-3.5 text-[var(--accent)]" />
            Test Notification
          </button>
        </div>
      </section>

      {/* Windows Startup & System Tray */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <MonitorCog className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--accent)]" />
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Desktop Startup &amp; System Tray
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Keep RJSP BIR running quietly in the background for automatic eBIRForms folder syncing and deadline alerts.
                {isWebPreview ? ' Applies automatically in the installed Windows desktop app.' : ''}
              </p>
            </div>
          </div>

          {!isWebPreview && desktopBridge && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => desktopBridge.hideToTray?.()}
                className="btn-tactile flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              >
                Minimize to Tray
              </button>
              <button
                type="button"
                onClick={() => desktopBridge.quitApp?.()}
                className="btn-tactile flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20 whitespace-nowrap"
              >
                <Power className="h-3.5 w-3.5" />
                Quit App
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5">
            <input
              type="checkbox"
              data-testid="settings-autostart-toggle"
              checked={settings.launchOnStartup}
              onChange={(e) => onUpdateSettings({ launchOnStartup: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="text-xs">
              <span className="block font-medium text-[var(--text-primary)]">
                Auto-start on Windows login
              </span>
              <span className="mt-0.5 block text-[var(--text-muted)]">
                Automatically launches RJSP BIR minimized in the system tray when you sign in to Windows.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5">
            <input
              type="checkbox"
              data-testid="settings-minimize-tray-toggle"
              checked={settings.minimizeToTray}
              onChange={(e) => onUpdateSettings({ minimizeToTray: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="text-xs">
              <span className="block font-medium text-[var(--text-primary)]">
                Minimize to System Tray on close
              </span>
              <span className="mt-0.5 block text-[var(--text-muted)]">
                Clicking the close (×) button hides RJSP BIR to the system tray instead of exiting completely. Right-click the tray icon to quit.
              </span>
            </span>
          </label>
        </div>
      </section>

      {/* Windows Desktop Build Kit (Web Preview Only) */}
      {isWebPreview && (
        <section
          data-testid="settings-build-kit-section"
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--accent)]">
                <Package className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Windows Desktop Build Kit
                </h2>
                <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-[var(--text-muted)]">
                  Contains the full source code, pre-built interface, multi-resolution Windows icon, Electron shell, and{' '}
                  <span className="font-mono-num text-[var(--text-secondary)]">BUILD_INSTALLER.bat</span>. Extract and run the batch file on Windows 10/11 to automatically acquire the Node.js 22 runtime and Electron DLLs and compile{' '}
                  <span className="font-mono-num text-[var(--text-secondary)]">RJSP-BIR-Setup-1.0.0.exe</span>.
                </p>
                {kitInfo && (
                  <p className="font-mono-num mt-1.5 text-[11px] text-[var(--text-secondary)]">
                    Archive: RJSP-BIR-Windows-Build-Kit.zip · {formatSize(kitInfo.sizeBytes)}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onDownloadBuildKit}
              disabled={isDownloadingKit}
              className="btn-tactile flex shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
              style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
            >
              <Download className={`h-3.5 w-3.5 ${isDownloadingKit ? 'animate-pulse' : ''}`} />
              {isDownloadingKit ? 'Preparing Zip...' : 'Download Build Kit (.zip)'}
            </button>
          </div>
        </section>
      )}

      {/* Local Database & About */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-start gap-4">
          <img
            src="/icon-128.png"
            alt="RJSP BIR application icon"
            width={52}
            height={52}
            className="h-13 w-13 shrink-0 rounded-xl object-contain"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <div className="flex items-baseline gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  RJSP BIR
                </h2>
                <span className="font-mono-num text-xs text-[var(--text-muted)]">Version 1.0</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Made by RJSP (Rodney Jan S. Parian)
              </p>
            </div>
            <dl className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[var(--text-muted)]">Local Database Engine</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">
                  SQLite (WAL mode · 100% offline local storage)
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Runtime Platform</dt>
                <dd className="font-mono-num mt-0.5 text-[var(--text-primary)]">{platform}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[var(--text-muted)]">Database File Location</dt>
                <dd className="font-mono-num mt-0.5 break-all text-[11px] text-[var(--text-secondary)]">
                  {dbPath}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => api.downloadJsonBackup()}
                className="btn-tactile flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]"
              >
                <FileJson className="h-3.5 w-3.5 text-[var(--accent)]" />
                Export JSON Backup
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setRestoreError(null);
                  try {
                    const parsed = JSON.parse(await file.text());
                    setRestoreConfirm({ filename: file.name, payload: parsed });
                  } catch {
                    setRestoreError('Invalid JSON backup file.');
                  }
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => restoreInputRef.current?.click()}
                className="btn-tactile flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                Restore JSON Backup
              </button>
            </div>

            {restoreError && (
              <div role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
                {restoreError}
              </div>
            )}

            {restoreConfirm && (
              <div className="flex flex-col gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between">
                <span>Replace all local profiles and records with {restoreConfirm.filename}?</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRestoreConfirm(null)}
                    className="rounded px-2 py-1 text-amber-200/80 hover:text-white"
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
                        await onRestoreBackup(restoreConfirm.payload);
                        setRestoreConfirm(null);
                      } catch (err) {
                        setRestoreError(err instanceof Error ? err.message : 'Restore failed.');
                      } finally {
                        setRestoreBusy(false);
                      }
                    }}
                    className="rounded bg-amber-500 px-2.5 py-1 font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
