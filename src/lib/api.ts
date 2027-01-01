/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  AppSettings,
  BootstrapPayload,
  DetectedEbirProfileFormat,
  FiledReturn,
  FilingObligation,
  ParsedEbirProfileRecord,
  ProfileComplianceOverview,
  ProfileDeletePreview,
  ProfileDeleteResult,
  ProfileSummary,
  ReturnAttachment,
  SavingsEntry,
  SavingsTarget,
  ScanLogEntry,
  SyncResponse,
  TaxpayerProfile,
} from '../../shared/types';

export interface DesktopBridge {
  isDesktop: boolean;
  platform: string;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  selectFolder: () => Promise<string | null>;
  openPath: (targetPath: string) => Promise<boolean>;
  showNotification?: (payload: { title: string; body: string }) => Promise<boolean>;
  onMaximizedChange?: (cb: (maximized: boolean) => void) => () => void;
}

declare global {
  interface Window {
    desktopAPI?: DesktopBridge;
  }
}

export function getDesktopBridge(): DesktopBridge | null {
  if (typeof window !== 'undefined' && window.desktopAPI?.isDesktop) {
    return window.desktopAPI;
  }
  return null;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

function saveBlobToDisk(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function isValidZipBytes(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 100000 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export const api = {
  bootstrap: () => requestJson<BootstrapPayload>('/api/bootstrap'),

  updateProfile: (patch: Partial<TaxpayerProfile>) =>
    requestJson<{
      profile: TaxpayerProfile;
      profiles: ProfileSummary[];
      activeProfileId: number;
      scanLog: ScanLogEntry | null;
      filedReturns: FiledReturn[];
      obligations: FilingObligation[];
      detectedDirectories: BootstrapPayload['detectedDirectories'];
      scanLogs: ScanLogEntry[];
    }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  createProfile: (patch?: Partial<TaxpayerProfile>) =>
    requestJson<BootstrapPayload>('/api/profiles', {
      method: 'POST',
      body: JSON.stringify(patch ?? {}),
    }),

  activateProfile: (id: number) =>
    requestJson<BootstrapPayload>(`/api/profiles/${encodeURIComponent(String(id))}/activate`, {
      method: 'POST',
    }),

  getProfileDeletePreview: (id: number) =>
    requestJson<ProfileDeletePreview>(
      `/api/profiles/${encodeURIComponent(String(id))}/delete-preview`
    ),

  deleteProfile: (id: number, options: { deleteEbirFiles?: boolean } = {}) =>
    requestJson<{ deleteResult: ProfileDeleteResult; bootstrap: BootstrapPayload }>(
      `/api/profiles/${encodeURIComponent(String(id))}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ deleteEbirFiles: Boolean(options.deleteEbirFiles) }),
      }
    ),

  getProfilesOverview: () =>
    requestJson<{ profileOverviews: ProfileComplianceOverview[]; activeProfileId: number }>(
      '/api/profiles/overview'
    ),

  getEbirProfileFormat: (directory?: string) =>
    requestJson<{ format: DetectedEbirProfileFormat; profiles: ParsedEbirProfileRecord[] }>(
      `/api/ebir/profile-format${directory ? `?directory=${encodeURIComponent(directory)}` : ''}`
    ),

  importEbirProfiles: (directory?: string) =>
    requestJson<{
      imported: number;
      updated: number;
      format: DetectedEbirProfileFormat;
      bootstrap: BootstrapPayload;
    }>('/api/ebir/profile-format/import', {
      method: 'POST',
      body: JSON.stringify({ directory }),
    }),

  writeEbirProfile: (directory?: string) =>
    requestJson<{
      ok: true;
      action: 'updated' | 'appended' | 'created';
      path: string;
      format: DetectedEbirProfileFormat;
    }>('/api/ebir/profile-format/write', {
      method: 'POST',
      body: JSON.stringify({ directory }),
    }),

  syncNow: (directory?: string) =>
    requestJson<SyncResponse & { profile: TaxpayerProfile; scanLogs: ScanLogEntry[] }>('/api/sync', {
      method: 'POST',
      body: JSON.stringify({ directory }),
    }),

  uploadXmlFiles: (files: { filename: string; content: string }[]) =>
    requestJson<SyncResponse & { scanLogs: ScanLogEntry[] }>(
      '/api/returns/upload',
      {
        method: 'POST',
        body: JSON.stringify({ files }),
      }
    ),

  addManualReturn: (payload: {
    formCode: string;
    returnPeriod: string;
    periodEndDate?: string;
    dateFiled: string;
    confirmationNumber: string;
    grossSales: number;
    taxableIncome: number;
    taxDue: number;
    taxCredits: number;
    penalties: number;
    amountPayable?: number;
    amountPaid?: number;
    notes?: string;
  }) =>
    requestJson<{ filedReturns: FiledReturn[]; obligations: FilingObligation[] }>(
      '/api/returns/manual',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  deleteReturn: (id: string) =>
    requestJson<{ filedReturns: FiledReturn[]; obligations: FilingObligation[] }>(
      `/api/returns/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  uploadAttachment: (returnId: string, filename: string, base64: string) =>
    requestJson<{ attachment: ReturnAttachment; filedReturns: FiledReturn[] }>(
      `/api/returns/${encodeURIComponent(returnId)}/attachments`,
      {
        method: 'POST',
        body: JSON.stringify({ filename, base64 }),
      }
    ),

  deleteAttachment: (attachmentId: string) =>
    requestJson<{ filedReturns: FiledReturn[] }>(
      `/api/attachments/${encodeURIComponent(attachmentId)}`,
      { method: 'DELETE' }
    ),

  downloadAttachment: async (attachment: ReturnAttachment): Promise<void> => {
    try {
      const res = await fetch(`/api/attachments/${encodeURIComponent(attachment.id)}/download`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        const buf = await res.arrayBuffer();
        // Guard against proxy returning an HTML interstitial page instead of the file
        if (buf.byteLength === attachment.sizeBytes && !contentType.includes('text/html')) {
          saveBlobToDisk(new Blob([buf], { type: attachment.mimeType }), attachment.filename);
          return;
        }
      }
    } catch {
      // Fall through to JSON base64 transport
    }

    const payload = await requestJson<{
      filename: string;
      mimeType: string;
      sizeBytes: number;
      base64: string;
    }>(`/api/attachments/${encodeURIComponent(attachment.id)}/json-payload`, {
      credentials: 'include',
      cache: 'no-store',
    });
    const bytes = decodeBase64ToBytes(payload.base64);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    saveBlobToDisk(
      new Blob([copy], { type: payload.mimeType || attachment.mimeType }),
      payload.filename || attachment.filename
    );
  },

  addSavingsEntry: (payload: Omit<SavingsEntry, 'id' | 'createdAt'>) =>
    requestJson<{ entry: SavingsEntry; savingsEntries: SavingsEntry[] }>('/api/savings/entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSavingsEntry: (id: string, patch: Partial<Omit<SavingsEntry, 'id' | 'createdAt'>>) =>
    requestJson<{ entry: SavingsEntry; savingsEntries: SavingsEntry[] }>(
      `/api/savings/entries/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(patch),
      }
    ),

  deleteSavingsEntry: (id: string) =>
    requestJson<{ savingsEntries: SavingsEntry[] }>(
      `/api/savings/entries/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  saveSavingsTarget: (payload: {
    id?: string;
    formCode: string;
    taxablePeriod: string;
    dueDate: string;
    targetAmount: number;
    notes?: string;
  }) =>
    requestJson<{ target: SavingsTarget; savingsTargets: SavingsTarget[] }>('/api/savings/targets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteSavingsTarget: (id: string) =>
    requestJson<{ savingsTargets: SavingsTarget[] }>(
      `/api/savings/targets/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  updateSettings: (patch: Partial<AppSettings>) =>
    requestJson<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  clearAllData: () => requestJson<BootstrapPayload>('/api/data/clear', { method: 'POST' }),

  downloadCsv: (scope: 'returns' | 'savings' | 'obligations', year: number | 'all' = 'all') => {
    const filename =
      scope === 'savings'
        ? 'rjsp-bir-tax-savings.csv'
        : scope === 'obligations'
          ? 'rjsp-bir-filing-schedule.csv'
          : 'rjsp-bir-filed-returns.csv';
    const url = `/api/export/csv?scope=${encodeURIComponent(scope)}&year=${encodeURIComponent(String(year))}`;
    fetch(url, { credentials: 'include', cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`Export failed (${res.status})`);
        return res.blob();
      })
      .then((blob) => saveBlobToDisk(blob, filename))
      .catch(() => {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
      });
  },

  downloadJsonBackup: () => {
    fetch('/api/export/json', { credentials: 'include', cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`Backup failed (${res.status})`);
        return res.blob();
      })
      .then((blob) => saveBlobToDisk(blob, 'rjsp-bir-local-backup.json'))
      .catch(() => {
        const a = document.createElement('a');
        a.href = '/api/export/json';
        a.download = 'rjsp-bir-local-backup.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
      });
  },

  restoreJsonBackup: (backupObject: unknown) =>
    requestJson<{
      summary: {
        profilesRestored: number;
        returnsRestored: number;
        savingsRestored: number;
        targetsRestored: number;
      };
      bootstrap: BootstrapPayload;
    }>('/api/import/json', {
      method: 'POST',
      body: JSON.stringify(backupObject),
    }),

  getBuildKitInfo: () =>
    requestJson<{ available: boolean; filename: string; sizeBytes: number }>(
      '/api/build-kit/info'
    ),

  downloadBuildKit: async (): Promise<{ filename: string; sizeBytes: number }> => {
    const defaultFilename = 'RJSP-BIR-Windows-Build-Kit.zip';

    // Stage 1: Direct binary fetch with credentials & strict zip header/size verification
    try {
      const res = await fetch('/api/build-kit/download', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.ok) {
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        if (isValidZipBytes(bytes)) {
          saveBlobToDisk(new Blob([bytes], { type: 'application/zip' }), defaultFilename);
          return { filename: defaultFilename, sizeBytes: bytes.byteLength };
        }
      }
    } catch {
      // Fall through to JSON base64 transport
    }

    // Stage 2: Safe JSON base64 transport (bypasses proxies that alter zip attachment downloads)
    const payload = await requestJson<{ filename: string; sizeBytes: number; base64: string }>(
      '/api/build-kit/json-payload',
      { credentials: 'include', cache: 'no-store' }
    );
    const bytes = decodeBase64ToBytes(payload.base64);
    if (!isValidZipBytes(bytes) || bytes.byteLength !== payload.sizeBytes) {
      throw new Error(
        `Build kit download integrity check failed (received ${bytes.byteLength} bytes).`
      );
    }

    const filename = payload.filename || defaultFilename;
    const blobBytes = new Uint8Array(bytes.byteLength);
    blobBytes.set(bytes);
    saveBlobToDisk(new Blob([blobBytes], { type: 'application/zip' }), filename);
    return { filename, sizeBytes: bytes.byteLength };
  },
};
