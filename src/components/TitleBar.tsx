/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { Maximize2, Menu, Minimize2, Minus, Square, X } from 'lucide-react';
import { getDesktopBridge } from '../lib/api';

interface TitleBarProps {
  activeSectionTitle: string;
  onOpenMobileMenu: () => void;
  minimizeToTray?: boolean;
}

export function TitleBar({ activeSectionTitle, onOpenMobileMenu, minimizeToTray }: TitleBarProps) {
  const bridge = getDesktopBridge();
  const [isMaximized, setIsMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!bridge) {
      const handleFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
      document.addEventListener('fullscreenchange', handleFs);
      return () => document.removeEventListener('fullscreenchange', handleFs);
    }

    bridge.isMaximized().then(setIsMaximized).catch(() => {});
    const unsubscribe = bridge.onMaximizedChange?.((maxed) => setIsMaximized(maxed));
    return () => unsubscribe?.();
  }, [bridge]);

  const handleToggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <header className="no-print app-drag flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-window)] pl-3 pr-0 text-xs">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="app-no-drag btn-tactile flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-white lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <img
          src="/icon-32.png"
          alt="RJSP BIR"
          width={20}
          height={20}
          className="h-5 w-5 shrink-0 rounded-[4px] object-contain"
        />

        <div className="flex min-w-0 items-center gap-2">
          <span className="font-display text-[13px] font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
            RJSP BIR
          </span>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            /
          </span>
          <span className="truncate text-[12px] text-[var(--text-secondary)]">
            {activeSectionTitle}
          </span>
        </div>
      </div>

      <div className="app-no-drag flex h-full items-center shrink-0">
        {bridge ? (
          <>
            <button
              type="button"
              onClick={() => bridge.minimizeWindow()}
              aria-label="Minimize window"
              className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => bridge.toggleMaximizeWindow().then(setIsMaximized)}
              aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
              className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-white"
            >
              {isMaximized ? (
                <Minimize2 className="h-3 w-3" />
              ) : (
                <Square className="h-3 w-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => bridge.closeWindow()}
              title={minimizeToTray ? 'Minimize to System Tray' : 'Close window'}
              aria-label={minimizeToTray ? 'Minimize to System Tray' : 'Close window'}
              className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-red-600 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="mr-2 flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>
        )}
      </div>
    </header>
  );
}
