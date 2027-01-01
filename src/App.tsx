/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  BootstrapPayload,
  SavingsEntry,
  TaxpayerProfile,
} from '../shared/types';
import { api, getDesktopBridge } from './lib/api';
import {
  computeTaxSummary,
  filterReturnsByYear,
  getAvailableTaxYears,
} from './lib/calculations';
import { OverviewView } from './components/OverviewView';
import { ProfileView } from './components/ProfileView';
import { ReportsView } from './components/ReportsView';
import { ReturnsView } from './components/ReturnsView';
import { SavingsView } from './components/SavingsView';
import { SettingsView } from './components/SettingsView';
import { SyncView } from './components/SyncView';
import { NAV_ITEMS, Sidebar, type NavTab } from './components/Sidebar';
import { TitleBar } from './components/TitleBar';

export default function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDownloadingKit, setIsDownloadingKit] = useState(false);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const isWebPreview = useMemo(() => !getDesktopBridge(), []);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      setError(null);
      const payload = await api.bootstrap();
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to local database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Apply customizable accent theme on document root
  useEffect(() => {
    const theme = data?.settings.accentTheme ?? 'emerald';
    if (theme === 'emerald') {
      document.documentElement.removeAttribute('data-accent');
    } else {
      document.documentElement.setAttribute('data-accent', theme);
    }
  }, [data?.settings.accentTheme]);

  const handleSaveProfile = useCallback(
    async (patch: Partial<TaxpayerProfile>) => {
      const res = await api.updateProfile(patch);
      setData((prev) =>
        prev
          ? {
              ...prev,
              profile: res.profile,
              filedReturns: res.filedReturns,
              obligations: res.obligations,
              detectedDirectories: res.detectedDirectories,
              scanLogs: res.scanLogs,
            }
          : prev
      );
      if (res.scanLog) {
        showToast(`Profile saved · ${res.scanLog.message}`);
      } else {
        showToast('Taxpayer profile saved locally.');
      }
      return { scanLog: res.scanLog };
    },
    [showToast]
  );

  const handleSyncDirectory = useCallback(
    async (dir?: string) => {
      setIsSyncing(true);
      try {
        const res = await api.syncNow(dir);
        setData((prev) =>
          prev
            ? {
                ...prev,
                profile: res.profile,
                filedReturns: res.filedReturns,
                obligations: res.obligations,
                detectedDirectories: res.detectedDirectories,
                scanLogs: res.scanLogs,
              }
            : prev
        );
        showToast(res.scanLog.message, res.scanLog.status === 'ok' ? 'info' : 'error');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Sync failed.', 'error');
      } finally {
        setIsSyncing(false);
      }
    },
    [showToast]
  );

  const handleUploadXmlFiles = useCallback(
    async (files: { filename: string; content: string }[]) => {
      const res = await api.uploadXmlFiles(files);
      setData((prev) =>
        prev
          ? {
              ...prev,
              filedReturns: res.filedReturns,
              obligations: res.obligations,
              detectedDirectories: res.detectedDirectories,
              scanLogs: res.scanLogs,
              usingSampleData: res.usingSampleData,
            }
          : prev
      );
      showToast(res.scanLog.message);
    },
    [showToast]
  );

  const handleAddManualReturn = useCallback(
    async (payload: Parameters<typeof api.addManualReturn>[0]) => {
      const res = await api.addManualReturn(payload);
      setData((prev) =>
        prev
          ? { ...prev, filedReturns: res.filedReturns, obligations: res.obligations }
          : prev
      );
      showToast('Verified filed return saved locally.');
    },
    [showToast]
  );

  const handleDeleteReturn = useCallback(
    async (id: string) => {
      const res = await api.deleteReturn(id);
      setData((prev) =>
        prev
          ? { ...prev, filedReturns: res.filedReturns, obligations: res.obligations }
          : prev
      );
      showToast('Filed return removed from local archive.');
    },
    [showToast]
  );

  const handleAddSavingsEntry = useCallback(
    async (payload: Omit<SavingsEntry, 'id' | 'createdAt'>) => {
      const res = await api.addSavingsEntry(payload);
      setData((prev) => (prev ? { ...prev, savingsEntries: res.savingsEntries } : prev));
      showToast('Savings entry recorded.');
    },
    [showToast]
  );

  const handleDeleteSavingsEntry = useCallback(
    async (id: string) => {
      const res = await api.deleteSavingsEntry(id);
      setData((prev) => (prev ? { ...prev, savingsEntries: res.savingsEntries } : prev));
      showToast('Savings entry removed.');
    },
    [showToast]
  );

  const handleSaveSavingsTarget = useCallback(
    async (payload: Parameters<typeof api.saveSavingsTarget>[0]) => {
      const res = await api.saveSavingsTarget(payload);
      setData((prev) => (prev ? { ...prev, savingsTargets: res.savingsTargets } : prev));
      showToast('Savings target saved.');
    },
    [showToast]
  );

  const handleDeleteSavingsTarget = useCallback(
    async (id: string) => {
      const res = await api.deleteSavingsTarget(id);
      setData((prev) => (prev ? { ...prev, savingsTargets: res.savingsTargets } : prev));
      showToast('Savings target removed.');
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const res = await api.updateSettings(patch);
    setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
  }, []);

  const handleClearAllData = useCallback(async () => {
    const next = await api.clearAllData();
    setData(next);
    showToast('All local taxpayer data has been cleared.');
  }, [showToast]);

  const handleDownloadBuildKit = useCallback(async () => {
    if (isDownloadingKit) return;
    setIsDownloadingKit(true);
    try {
      const result = await api.downloadBuildKit();
      const mb = (result.sizeBytes / (1024 * 1024)).toFixed(2);
      showToast(`Downloaded ${result.filename} (${mb} MB).`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to download Windows Build Kit.',
        'error'
      );
    } finally {
      setIsDownloadingKit(false);
    }
  }, [isDownloadingKit, showToast]);

  const availableYears = useMemo(
    () => (data ? getAvailableTaxYears(data.filedReturns) : []),
    [data]
  );

  const yearScopedReturns = useMemo(
    () =>
      data ? filterReturnsByYear(data.filedReturns, data.settings.fiscalYearFilter) : [],
    [data]
  );

  const stats = useMemo(
    () =>
      data
        ? computeTaxSummary(yearScopedReturns, data.savingsEntries, data.savingsTargets)
        : computeTaxSummary([], [], []),
    [data, yearScopedReturns]
  );

  const activeNavTitle =
    NAV_ITEMS.find((item) => item.id === activeTab)?.title ?? 'Overview';

  if (loading) {
    return (
      <div className="flex h-screen flex-col bg-[var(--bg-window)] text-[var(--text-primary)]">
        <div className="flex h-10 items-center border-b border-[var(--border-subtle)] px-3">
          <img src="/icon-32.png" alt="RJSP BIR" width={20} height={20} className="mr-2 h-5 w-5" />
          <span className="font-display text-[13px] font-semibold">RJSP BIR</span>
        </div>
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="text-center">
            <img
              src="/icon-128.png"
              alt="RJSP BIR"
              width={48}
              height={48}
              className="mx-auto h-12 w-12 rounded-xl opacity-90"
            />
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              Loading local SQLite tax database...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-[var(--bg-window)] p-6 text-center text-[var(--text-primary)]">
        <img src="/icon-128.png" alt="RJSP BIR" width={48} height={48} className="mb-3 h-12 w-12 rounded-xl" />
        <h1 className="font-display text-lg font-semibold">Unable to open local database</h1>
        <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">{error}</p>
        <button
          type="button"
          onClick={loadBootstrap}
          className="btn-tactile mt-4 rounded-lg px-4 py-2 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] print:h-auto print:overflow-visible print:bg-white">
      <TitleBar
        activeSectionTitle={activeNavTitle}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden print:overflow-visible">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          profile={data.profile}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          filedCount={data.filedReturns.length}
          isWebPreview={isWebPreview}
          isDownloadingKit={isDownloadingKit}
          onDownloadBuildKit={handleDownloadBuildKit}
        />

        <main className="min-w-0 flex-1 overflow-y-auto bg-[var(--bg-canvas)] px-4 py-5 sm:px-5 lg:px-6 xl:px-7 print:overflow-visible print:bg-white print:p-0">
          <div className="mx-auto w-full max-w-[1380px]">
            {activeTab === 'overview' && (
              <OverviewView
                profile={data.profile}
                filedReturns={yearScopedReturns}
                obligations={data.obligations}
                stats={stats}
                latestScan={data.scanLogs[0] ?? null}
                currencySymbol={data.settings.currencySymbol}
                fiscalYearFilter={data.settings.fiscalYearFilter}
                availableYears={availableYears}
                isSyncing={isSyncing}
                onChangeYearFilter={(yr) => handleUpdateSettings({ fiscalYearFilter: yr })}
                onSyncNow={() => handleSyncDirectory()}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                profile={data.profile}
                onSaveProfile={handleSaveProfile}
              />
            )}

            {activeTab === 'returns' && (
              <ReturnsView
                filedReturns={data.filedReturns}
                currencySymbol={data.settings.currencySymbol}
                compactTables={data.settings.compactTables}
                onAddManualReturn={handleAddManualReturn}
                onDeleteReturn={handleDeleteReturn}
              />
            )}

            {activeTab === 'savings' && (
              <SavingsView
                entries={data.savingsEntries}
                targets={data.savingsTargets}
                stats={stats}
                currencySymbol={data.settings.currencySymbol}
                requiredForms={data.profile.requiredForms}
                onAddEntry={handleAddSavingsEntry}
                onDeleteEntry={handleDeleteSavingsEntry}
                onSaveTarget={handleSaveSavingsTarget}
                onDeleteTarget={handleDeleteSavingsTarget}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsView
                profile={data.profile}
                filedReturns={data.filedReturns}
                savingsEntries={data.savingsEntries}
                obligations={data.obligations}
                currencySymbol={data.settings.currencySymbol}
              />
            )}

            {activeTab === 'sync' && (
              <SyncView
                profile={data.profile}
                detectedDirectories={data.detectedDirectories}
                scanLogs={data.scanLogs}
                isSyncing={isSyncing}
                onSyncDirectory={handleSyncDirectory}
                onUploadXmlFiles={handleUploadXmlFiles}
                onClearAllData={handleClearAllData}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                settings={data.settings}
                dbPath={data.dbPath}
                platform={data.platform}
                isWebPreview={isWebPreview}
                isDownloadingKit={isDownloadingKit}
                onDownloadBuildKit={handleDownloadBuildKit}
                onUpdateSettings={handleUpdateSettings}
              />
            )}
          </div>
        </main>
      </div>

      {/* Transient notification toast */}
      {toast && (
        <div
          role={toast.kind === 'error' ? 'alert' : 'status'}
          className={`no-print fixed bottom-4 right-4 z-50 max-w-sm rounded-lg border px-4 py-2.5 text-xs shadow-xl ${
            toast.kind === 'error'
              ? 'border-red-500/40 bg-[#271b1d] text-red-200'
              : 'border-[var(--accent-border)] bg-[#202424] text-[var(--text-primary)]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
