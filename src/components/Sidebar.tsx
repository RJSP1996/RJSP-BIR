/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Download,
  FileCheck2,
  FileSpreadsheet,
  FolderSync,
  LayoutDashboard,
  PiggyBank,
  Settings,
  UserCheck,
  X,
} from 'lucide-react';
import { formatTin } from '../../shared/birForms';
import type { TaxpayerProfile } from '../../shared/types';

export type NavTab =
  | 'overview'
  | 'profile'
  | 'returns'
  | 'savings'
  | 'reports'
  | 'sync'
  | 'settings';

export const NAV_ITEMS: { id: NavTab; label: string; title: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', title: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'Taxpayer Profile', title: 'Taxpayer Profile', icon: UserCheck },
  { id: 'returns', label: 'Filed Returns', title: 'Filed Returns', icon: FileCheck2 },
  { id: 'savings', label: 'Tax Savings', title: 'Tax Savings Tracker', icon: PiggyBank },
  { id: 'reports', label: 'Reports', title: 'Exportable Reports', icon: FileSpreadsheet },
  { id: 'sync', label: 'eBIRForms Sync', title: 'eBIRForms Auto-Sync', icon: FolderSync },
  { id: 'settings', label: 'Settings', title: 'Application Settings', icon: Settings },
];

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  profile: TaxpayerProfile;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  filedCount: number;
  isWebPreview: boolean;
  isDownloadingKit: boolean;
  onDownloadBuildKit: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  profile,
  mobileOpen,
  onCloseMobile,
  filedCount,
  isWebPreview,
  isDownloadingKit,
  onDownloadBuildKit,
}: SidebarProps) {
  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[var(--bg-window)] px-3 py-4">
      <div>
        {/* Taxpayer Identity Block */}
        <div className="mb-5 flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
          <img
            src="/icon-128.png"
            alt="RJSP BIR Icon"
            width={34}
            height={34}
            className="h-8.5 w-8.5 shrink-0 rounded-md object-contain"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
              {profile.fullName || 'No Profile Yet'}
            </div>
            <div className="font-mono-num truncate text-[10.5px] text-[var(--text-muted)]">
              {profile.tin ? formatTin(profile.tin, profile.branchCode) : 'No TIN set'}
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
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
                {item.id === 'returns' && (
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                    {filedCount}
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
          <div className="text-[11px] font-medium text-[var(--text-secondary)]">RJSP BIR</div>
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
