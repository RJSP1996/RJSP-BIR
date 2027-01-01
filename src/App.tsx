/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  BootstrapPayload,
  TaxpayerProfile,
} from '../shared/types';
import { api, getDesktopBridge } from './lib/api';
import {
  computeTaxSummary,
  filterReturnsByYear,
  getAvailableTaxYears,
} from './lib/calculations';
import { CalendarView } from './components/CalendarView';
import { DeleteProfileDialog } from './components/DeleteProfileDialog';
import { OverviewView } from './components/OverviewView';
import { ProfilesView } from './components/ProfilesView';
import { ProfileView } from './components/ProfileView';
import { ReportsView } from './components/ReportsView';
import { ReturnsView } from './components/ReturnsView';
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
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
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
    const timer = window.setTimeout(() => {
      api
        .bootstrap()
        .then((fresh) => {
          setData((prev) => (prev ? fresh : prev));
        })
        .catch(() => {
          // Non-blocking background refresh after startup sync
        });
    }, 1800);
    return () => window.clearTimeout(timer);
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

  const refreshProfileOverviews = useCallback(async () => {
    try {
      const res = await api.getProfilesOverview();
      setData((prev) =>
        prev ? { ...prev, profileOverviews: res.profileOverviews } : prev
      );
    } catch {
      // Non-blocking refresh
    }
  }, []);

  const handleSaveProfile = useCallback(
    async (patch: Partial<TaxpayerProfile>) => {
      const res = await api.updateProfile(patch);
      setData((prev) =>
        prev
          ? {
              ...prev,
              profile: res.profile,
              profiles: res.profiles,
              activeProfileId: res.activeProfileId,
              filedReturns: res.filedReturns,
              obligations: res.obligations,
              detectedDirectories: res.detectedDirectories,
              scanLogs: res.scanLogs,
            }
          : prev
      );
      void refreshProfileOverviews();
      if (res.scanLog) {
        showToast(`Profile saved · ${res.scanLog.message}`);
      } else {
        showToast('Taxpayer profile saved locally.');
      }
      return { scanLog: res.scanLog };
    },
    [refreshProfileOverviews, showToast]
  );

  const handleSwitchProfile = useCallback(
    async (id: number) => {
      const next = await api.activateProfile(id);
      setData(next);
      showToast(`Switched to ${next.profile.fullName || 'Selected Profile'}.`);
    },
    [showToast]
  );

  const handleSwitchAndNavigate = useCallback(
    async (id: number, tab: NavTab) => {
      if (data && id !== data.activeProfileId) {
        const next = await api.activateProfile(id);
        setData(next);
        showToast(`Switched to ${next.profile.fullName || 'Selected Profile'}.`);
      }
      setActiveTab(tab);
    },
    [data, showToast]
  );

  const handleCreateProfile = useCallback(
    async (name: string) => {
      const next = await api.createProfile(name ? { fullName: name } : {});
      setData(next);
      showToast(`Created profile${name ? `: ${name}` : ''}.`);
    },
    [showToast]
  );

  const handleRequestDeleteProfile = useCallback((id: number, name: string) => {
    setDeleteTarget({ id, name });
  }, []);

  const handleConfirmDeleteProfile = useCallback(
    async (id: number, deleteEbirFiles: boolean) => {
      const { deleteResult, bootstrap } = await api.deleteProfile(id, { deleteEbirFiles });
      setData(bootstrap);
      setDeleteTarget(null);

      const parts: string[] = [];
      parts.push(`${deleteResult.dbDeleted.filedReturns} return(s)`);
      if (deleteResult.attachmentsDeleted > 0) {
        parts.push(`${deleteResult.attachmentsDeleted} attachment(s)`);
      }
      if (deleteResult.ebirFilesDeleted > 0) {
        parts.push(`${deleteResult.ebirFilesDeleted} eBIRForms file(s)`);
      }
      if (deleteResult.ebirEntriesRemoved > 0) {
        parts.push(`${deleteResult.ebirEntriesRemoved} shared profile entry(ies)`);
      }

      const failNote =
        deleteResult.failedPaths.length > 0
          ? ` · ${deleteResult.failedPaths.length} file(s) could not be deleted`
          : '';
      showToast(
        `Deleted "${deleteResult.deletedProfileName}": ${parts.join(', ')}${failNote}.`,
        deleteResult.failedPaths.length > 0 ? 'error' : 'info'
      );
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
                profiles: res.profiles ?? prev.profiles,
                profileOverviews: res.profileOverviews ?? prev.profileOverviews,
                activeProfileId: res.activeProfileId ?? prev.activeProfileId,
                filedReturns: res.filedReturns,
                obligations: res.obligations,
                detectedDirectories: res.detectedDirectories,
                scanLogs: res.scanLogs,
              }
            : prev
        );
        showToast(res.scanLog.message, res.scanLog.status === 'ok' ? 'info' : 'error');
        void refreshProfileOverviews();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Sync failed.', 'error');
      } finally {
        setIsSyncing(false);
      }
    },
    [refreshProfileOverviews, showToast]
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
            }
          : prev
      );
      void refreshProfileOverviews();
      showToast(res.scanLog.message);
    },
    [refreshProfileOverviews, showToast]
  );

  const handleAddManualReturn = useCallback(
    async (payload: Parameters<typeof api.addManualReturn>[0]) => {
      const res = await api.addManualReturn(payload);
      setData((prev) =>
        prev
          ? { ...prev, filedReturns: res.filedReturns, obligations: res.obligations }
          : prev
      );
      void refreshProfileOverviews();
      showToast('Verified filed return saved locally.');
    },
    [refreshProfileOverviews, showToast]
  );

  const handleDeleteReturn = useCallback(
    async (id: string) => {
      const res = await api.deleteReturn(id);
      setData((prev) =>
        prev
          ? { ...prev, filedReturns: res.filedReturns, obligations: res.obligations }
          : prev
      );
      void refreshProfileOverviews();
      showToast('Filed return removed from local archive.');
    },
    [refreshProfileOverviews, showToast]
  );

  const handleUploadAttachment = useCallback(
    async (returnId: string, filename: string, base64: string) => {
      const res = await api.uploadAttachment(returnId, filename, base64);
      setData((prev) => (prev ? { ...prev, filedReturns: res.filedReturns } : prev));
      showToast(`Attached ${res.attachment.filename}.`);
    },
    [showToast]
  );

  const handleDeleteAttachment = useCallback(
    async (attachmentId: string) => {
      const res = await api.deleteAttachment(attachmentId);
      setData((prev) => (prev ? { ...prev, filedReturns: res.filedReturns } : prev));
      showToast('Attachment removed.');
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const res = await api.updateSettings(patch);
    setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
    if (patch.launchOnStartup !== undefined || patch.minimizeToTray !== undefined) {
      const bridge = getDesktopBridge();
      void bridge?.setDesktopPrefs?.({
        launchOnStartup: res.settings.launchOnStartup,
        minimizeToTray: res.settings.minimizeToTray,
      });
    }
  }, []);

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge || !data) return;

    let cancelled = false;
    bridge
      .getDesktopPrefs?.()
      .then((prefs) => {
        if (cancelled) return;
        setData((prev) => {
          if (!prev) return prev;
          if (
            prev.settings.launchOnStartup === prefs.launchOnStartup &&
            prev.settings.minimizeToTray === prefs.minimizeToTray
          ) {
            return prev;
          }
          void api.updateSettings({
            launchOnStartup: prefs.launchOnStartup,
            minimizeToTray: prefs.minimizeToTray,
          });
          return {
            ...prev,
            settings: {
              ...prev.settings,
              launchOnStartup: prefs.launchOnStartup,
              minimizeToTray: prefs.minimizeToTray,
            },
          };
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [Boolean(data)]);

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;

    const unsubscribe = bridge.onDesktopPrefsChange?.((prefs) => {
      setData((prev) =>
        prev
          ? {
              ...prev,
              settings: {
                ...prev.settings,
                launchOnStartup: prefs.launchOnStartup,
                minimizeToTray: prefs.minimizeToTray,
              },
            }
          : prev
      );
      void api.updateSettings({
        launchOnStartup: prefs.launchOnStartup,
        minimizeToTray: prefs.minimizeToTray,
      });
    });

    return () => unsubscribe?.();
  }, []);

  const handleClearAllData = useCallback(async () => {
    const next = await api.clearAllData();
    setData(next);
    showToast('All local taxpayer data has been cleared.');
  }, [showToast]);

  const handleRestoreBackup = useCallback(
    async (backupObject: unknown) => {
      const res = await api.restoreJsonBackup(backupObject);
      setData(res.bootstrap);
      const { profilesRestored, returnsRestored } = res.summary;
      showToast(
        `Backup restored: ${profilesRestored} profile(s), ${returnsRestored} return(s).`
      );
    },
    [showToast]
  );

  const dispatchDeadlineNotification = useCallback(
    async (title: string, body: string): Promise<boolean> => {
      const bridge = getDesktopBridge();
      if (bridge?.showNotification) {
        return Boolean(await bridge.showNotification({ title, body }));
      }
      if (typeof window !== 'undefined' && 'Notification' in window) {
        try {
          if (Notification.permission === 'granted') {
            new Notification(title, { body, icon: '/icon-128.png' });
            return true;
          }
          if (Notification.permission === 'default') {
            const perm = await Notification.requestPermission();
            if (perm === 'granted') {
              new Notification(title, { body, icon: '/icon-128.png' });
              return true;
            }
          }
        } catch {
          return false;
        }
      }
      return false;
    },
    []
  );

  const handleTestNotification = useCallback(async () => {
    const ok = await dispatchDeadlineNotification(
      'RJSP BIR Deadline Alert',
      'Notifications are enabled. You will be alerted when filings are overdue or due within 14 days.'
    );
    showToast(
      ok
        ? 'Test notification sent.'
        : 'In-app reminders are active. Enable system notifications to receive desktop alerts.'
    );
  }, [dispatchDeadlineNotification, showToast]);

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
    () => (data ? computeTaxSummary(yearScopedReturns) : computeTaxSummary([])),
    [data, yearScopedReturns]
  );

  const urgentDeadlineCount = useMemo(() => {
    if (!data) return 0;
    return data.obligations.filter(
      (o) => o.status === 'overdue' || (o.status === 'due-soon' && o.daysUntilDue <= 14)
    ).length;
  }, [data]);

  const { unfiledProfilesCount, hasOverdueProfiles } = useMemo(() => {
    if (!data?.profileOverviews) {
      return { unfiledProfilesCount: 0, hasOverdueProfiles: false };
    }
    const unfiled = data.profileOverviews.filter(
      (p) => p.overdueCount > 0 || p.dueSoonCount > 0
    );
    return {
      unfiledProfilesCount: unfiled.length,
      hasOverdueProfiles: data.profileOverviews.some((p) => p.overdueCount > 0),
    };
  }, [data?.profileOverviews]);

  // Deduplicated daily native Windows / browser notification for overdue or due-soon (<=14d) filings
  useEffect(() => {
    if (!data || !data.settings.deadlineNotificationsEnabled) return;
    const urgent = data.obligations.filter(
      (o) => o.status === 'overdue' || (o.status === 'due-soon' && o.daysUntilDue <= 14)
    );
    if (urgent.length === 0) return;

    const todayKey = `rjsp_bir_notified_${data.activeProfileId}_${new Date().toISOString().slice(0, 10)}`;
    try {
      if (localStorage.getItem(todayKey) === '1') return;
      localStorage.setItem(todayKey, '1');
    } catch {
      // Ignore storage restrictions
    }

    const summary = urgent
      .slice(0, 3)
      .map((o) =>
        o.status === 'overdue'
          ? `${o.formCode} (${o.periodLabel}, overdue ${Math.abs(o.daysUntilDue)}d)`
          : `${o.formCode} (${o.periodLabel}, due ${o.daysUntilDue === 0 ? 'today' : `in ${o.daysUntilDue}d`})`
      )
      .join(', ');
    void dispatchDeadlineNotification(
      `RJSP BIR · ${urgent.length} Filing Deadline${urgent.length === 1 ? '' : 's'}`,
      summary
    );
  }, [data, dispatchDeadlineNotification]);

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
        minimizeToTray={data.settings.minimizeToTray}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden print:overflow-visible">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          profile={data.profile}
          profiles={data.profiles}
          activeProfileId={data.activeProfileId}
          onSwitchProfile={handleSwitchProfile}
          onCreateProfile={handleCreateProfile}
          onRequestDeleteProfile={handleRequestDeleteProfile}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          filedCount={data.filedReturns.length}
          urgentDeadlineCount={urgentDeadlineCount}
          unfiledProfilesCount={unfiledProfilesCount}
          hasOverdueProfiles={hasOverdueProfiles}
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

            {activeTab === 'profiles' && (
              <ProfilesView
                profileOverviews={data.profileOverviews ?? []}
                activeProfileId={data.activeProfileId}
                currencySymbol={data.settings.currencySymbol}
                compactTables={data.settings.compactTables}
                onRefresh={refreshProfileOverviews}
                onSwitchAndNavigate={handleSwitchAndNavigate}
                onCreateProfile={handleCreateProfile}
                onRequestDeleteProfile={handleRequestDeleteProfile}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                profile={data.profile}
                onSaveProfile={handleSaveProfile}
                onRequestDeleteProfile={handleRequestDeleteProfile}
                onProfilesImported={(bootstrap, summary) => {
                  setData(bootstrap);
                  showToast(summary);
                }}
              />
            )}

            {activeTab === 'returns' && (
              <ReturnsView
                filedReturns={data.filedReturns}
                currencySymbol={data.settings.currencySymbol}
                compactTables={data.settings.compactTables}
                onAddManualReturn={handleAddManualReturn}
                onDeleteReturn={handleDeleteReturn}
                onUploadAttachment={handleUploadAttachment}
                onDeleteAttachment={handleDeleteAttachment}
              />
            )}

            {activeTab === 'calendar' && (
              <CalendarView
                profile={data.profile}
                filedReturns={data.filedReturns}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsView
                profile={data.profile}
                filedReturns={data.filedReturns}
                obligations={data.obligations}
                currencySymbol={data.settings.currencySymbol}
                onRestoreBackup={handleRestoreBackup}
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
                onRestoreBackup={handleRestoreBackup}
                onTestNotification={handleTestNotification}
              />
            )}
          </div>
        </main>
      </div>

      {/* Real Profile & eBIRForms File Deletion Confirmation Modal */}
      {deleteTarget && (
        <DeleteProfileDialog
          profileId={deleteTarget.id}
          profileName={deleteTarget.name}
          onCancel={() => setDeleteTarget(null)}
          onConfirmDelete={handleConfirmDeleteProfile}
        />
      )}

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
