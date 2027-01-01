/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FolderSync,
  LayoutDashboard,
  Plus,
  Settings,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatTin } from '../../shared/birForms';
import type { ProfileSummary, TaxpayerProfile } from '../../shared/types';

export type NavTab =
  | 'overview'
  | 'profiles'
  | 'profile'
  | 'returns'
  | 'calendar'
  | 'reports'
  | 'sync'
  | 'settings';

export const NAV_ITEMS: { id: NavTab; label: string; title: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', title: 'Overview', icon: LayoutDashboard },
  { id: 'profiles', label: 'All Profiles', title: 'All Taxpayer Profiles', icon: Users },
  { id: 'profile', label: 'Taxpayer Profile', title: 'Taxpayer Profile', icon: UserCheck },
  { id: 'returns', label: 'Filed Returns', title: 'Filed Returns', icon: FileCheck2 },
  { id: 'calendar', label: 'Calendar', title: 'Compliance Calendar', icon: CalendarDays },
  { id: 'reports', label: 'Reports', title: 'Exportable Reports', icon: FileSpreadsheet },
  { id: 'sync', label: 'eBIRForms Sync', title: 'eBIRForms Auto-Sync', icon: FolderSync },
  { id: 'settings', label: 'Settings', title: 'Application Settings', icon: Settings },
];

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  profile: TaxpayerProfile;
  profiles: ProfileSummary[];
  activeProfileId: number;
  onSwitchProfile: (id: number) => Promise<void>;
  onCreateProfile: (name: string) => Promise<void>;
  onRequestDeleteProfile: (id: number, name: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  filedCount: number;
  urgentDeadlineCount: number;
  unfiledProfilesCount: number;
  hasOverdueProfiles: boolean;
  isWebPreview: boolean;
  isDownloadingKit: boolean;
  onDownloadBuildKit: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  profile,
  profiles,
  activeProfileId,
  onSwitchProfile,
  onCreateProfile,
  onRequestDeleteProfile,
  mobileOpen,
  onCloseMobile,
  filedCount,
  urgentDeadlineCount,
  unfiledProfilesCount,
  hasOverdueProfiles,
  isWebPreview,
  isDownloadingKit,
  onDownloadBuildKit,
}: SidebarProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
        setCreating(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [switcherOpen]);

  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await onCreateProfile(newName.trim());
      setNewName('');
      setCreating(false);
      setSwitcherOpen(false);
      onSelectTab('profile');
      onCloseMobile();
    } finally {
      setBusy(false);
    }
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[var(--bg-window)] px-3 py-4">
      <div>
        {/* Taxpayer Identity Block / Profile Switcher */}
        <div ref={switcherRef} className="relative mb-5">
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
            <button
              type="button"
              data-testid="profile-switcher-trigger"
              aria-expanded={switcherOpen}
              aria-haspopup="listbox"
              onClick={() => {
                setSwitcherOpen((v) => !v);
                setCreating(false);
              }}
              className="btn-tactile flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <img
                src="/icon-128.png"
                alt="RJSP BIR Icon"
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-md object-contain"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
                  {profile.fullName || 'No Profile Yet'}
                </div>
                <div className="font-mono-num truncate text-[10.5px] text-[var(--text-muted)]">
                  {profile.tin ? formatTin(profile.tin) : 'No TIN set'}
                </div>
              </div>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
                  switcherOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-white lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {switcherOpen && (
            <div
              role="dialog"
              aria-label="Taxpayer profile switcher"
              className="fade-enter absolute left-0 right-0 top-full z-40 mt-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-2xl"
            >
              <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Taxpayer Profiles ({profiles.length})
              </div>

              {profiles.length === 0 ? (
                <div className="px-2 py-2 text-[11px] text-[var(--text-muted)]">
                  No taxpayer profiles yet.
                </div>
              ) : (
                <ul className="max-h-48 space-y-0.5 overflow-y-auto py-0.5">
                  {profiles.map((p) => {
                    const isActive = p.id === activeProfileId;
                    return (
                      <li key={p.id} className="group flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            if (isActive) {
                              setSwitcherOpen(false);
                              return;
                            }
                            setBusy(true);
                            try {
                              await onSwitchProfile(p.id);
                              setSwitcherOpen(false);
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs ${
                            isActive
                              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Check
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isActive ? 'text-[var(--accent)] opacity-100' : 'opacity-0'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">
                              {p.fullName || (p.tin ? `TIN ${formatTin(p.tin, p.branchCode)}` : 'Taxpayer Profile')}
                            </div>
                            <div className="font-mono-num truncate text-[10px] text-[var(--text-muted)]">
                              {p.tin ? formatTin(p.tin, p.branchCode) : 'No TIN set'}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          aria-label={`Delete profile ${p.fullName || p.tin || 'Taxpayer Profile'}`}
                          onClick={() => {
                            setSwitcherOpen(false);
                            onRequestDeleteProfile(p.id, p.fullName);
                          }}
                          className="shrink-0 rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-red-500/15 hover:text-red-300 group-hover:opacity-100 focus:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="mt-1 border-t border-[var(--border-subtle)] pt-1">
                {creating ? (
                  <form onSubmit={handleCreateSubmit} className="space-y-1.5 p-1">
                    <input
                      type="text"
                      autoFocus
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Last Name, First Name, Middle Name"
                      aria-label="New taxpayer profile name"
                      className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCreating(false);
                          setNewName('');
                        }}
                        className="rounded px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded px-2.5 py-1 text-[11px] font-semibold"
                        style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
                      >
                        Create
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    data-testid="new-profile-button"
                    onClick={() => setCreating(true)}
                    className="btn-tactile flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium text-[var(--accent)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    New Taxpayer Profile
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`btn-tactile flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-inset ring-[var(--accent-border)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'profiles' && (
                  <span
                    className={`font-mono-num text-[11px] font-semibold ${
                      unfiledProfilesCount > 0
                        ? hasOverdueProfiles
                          ? 'text-red-400'
                          : 'text-amber-400'
                        : 'text-[var(--text-muted)] font-normal'
                    }`}
                  >
                    {unfiledProfilesCount > 0 ? unfiledProfilesCount : profiles.length}
                  </span>
                )}
                {item.id === 'returns' && (
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                    {filedCount}
                  </span>
                )}
                {item.id === 'calendar' && urgentDeadlineCount > 0 && (
                  <span className="font-mono-num text-[11px] font-semibold text-amber-400">
                    {urgentDeadlineCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer + Web-Preview-Only Build Kit Download */}
      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3 px-1">
        {isWebPreview && (
          <button
            type="button"
            onClick={onDownloadBuildKit}
            disabled={isDownloadingKit}
            data-testid="sidebar-download-build-kit"
            className="btn-tactile flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-60 whitespace-nowrap"
          >
            <Download className={`h-3.5 w-3.5 shrink-0 text-[var(--accent)] ${isDownloadingKit ? 'animate-pulse' : ''}`} />
            {isDownloadingKit ? 'Preparing Zip...' : 'Download Build Kit'}
          </button>
        )}
        <div className="px-1">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
            <span>RJSP BIR</span>
            <span className="font-mono-num text-[10.5px] text-[var(--text-muted)]">v1.0</span>
          </div>
          <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
            Made by RJSP
            <br />
            Rodney Jan S. Parian
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="no-print hidden w-56 shrink-0 border-r border-[var(--border-subtle)] xl:w-60 lg:block">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] border-r border-[var(--border-subtle)] shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
