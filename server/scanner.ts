/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { normalizeTin } from '../shared/birForms.ts';
import { parseEbirXml } from '../shared/ebirParser.ts';
import type { DetectedDirectory, ScanLogEntry } from '../shared/types.ts';
import {
  addScanLog,
  getProfile,
  listProfiles,
  upsertFiledReturn,
} from './db.ts';

const MAX_XML_BYTES = 5 * 1024 * 1024; // 5 MB safety limit per XML file
const MAX_SCAN_DEPTH = 3;
const MAX_FILES_PER_SCAN = 1500;
const SKIP_SCAN_DIRS = new Set([
  'node_modules',
  '.git',
  'jre',
  'java',
  'bin',
  'lib',
  'help',
  'docs',
  'xslt',
  'xsd',
  'schema',
  'schemas',
  'fonts',
  'images',
  'img',
  'css',
  'js',
  'classes',
  'logs',
  'logfile',
  'profile',
  'profiles',
  'taxpayer',
  'taxpayers',
  'temp',
  'tmp',
  'install',
]);

export function getCandidateEbirDirectories(): { path: string; label: string }[] {
  const home = os.homedir();
  const list: { path: string; label: string }[] = [];

  if (process.platform === 'win32') {
    const seen = new Set<string>();
    const pushUnique = (p: string, label: string) => {
      const key = p.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({ path: p, label });
      }
    };
    pushUnique('C:\\eBIRForms', 'eBIRForms Installation (C:\\eBIRForms)');
    try {
      for (const entry of fs.readdirSync('C:\\', { withFileTypes: true })) {
        if (entry.isDirectory() && /^ebirforms/i.test(entry.name) && entry.name.toLowerCase() !== 'ebirforms') {
          const full = path.join('C:\\', entry.name);
          pushUnique(full, `eBIRForms Installation (${full})`);
        }
      }
    } catch {
      // Ignore inaccessible root
    }
    pushUnique('C:\\eBIRForms\\IAF_RDO_Copy', 'eBIRForms Default (IAF_RDO_Copy)');
    pushUnique('C:\\eBIRForms\\saves', 'eBIRForms Default (saves)');
    pushUnique('C:\\Program Files (x86)\\eBIRForms', 'Program Files (x86) eBIRForms');
    pushUnique('C:\\Program Files\\eBIRForms', 'Program Files eBIRForms');
    pushUnique('D:\\eBIRForms', 'Secondary Drive (D:\\eBIRForms)');
    pushUnique(path.join(home, 'Documents', 'eBIRForms'), 'Documents\\eBIRForms');
  } else {
    list.push(
      { path: path.join(home, 'eBIRForms'), label: 'Home eBIRForms Installation' },
      { path: path.join(home, 'eBIRForms', 'IAF_RDO_Copy'), label: 'Home eBIRForms (IAF_RDO_Copy)' },
      { path: path.join(home, 'Documents', 'eBIRForms'), label: 'Documents/eBIRForms' }
    );
  }

  return list;
}

function collectXmlFiles(
  rootDir: string,
  depth = 0,
  out: string[] = [],
  maxDepth = MAX_SCAN_DEPTH,
  maxFiles = MAX_FILES_PER_SCAN
): string[] {
  if (depth > maxDepth || out.length >= maxFiles) return out;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return out;
  }

  for (const entry of entries) {
    if (out.length >= maxFiles) break;
    if (entry.isSymbolicLink()) continue;
    const full = path.resolve(rootDir, entry.name);
    if (!full.startsWith(rootDir + path.sep)) continue;

    if (entry.isDirectory()) {
      if (SKIP_SCAN_DIRS.has(entry.name.toLowerCase())) continue;
      if (depth < maxDepth) {
        collectXmlFiles(full, depth + 1, out, maxDepth, maxFiles);
      }
    } else if (entry.isFile()) {
      const lower = entry.name.toLowerCase();
      if (lower.endsWith('.xml') || lower.endsWith('.ebir')) {
        out.push(full);
      }
    }
  }
  return out;
}

function getReturnSubfolders(rootDir: string): string[] {
  return ['IAF_RDO_Copy', 'saves']
    .map((sub) => path.join(rootDir, sub))
    .filter((subPath) => {
      try {
        return fs.existsSync(subPath) && fs.statSync(subPath).isDirectory();
      } catch {
        return false;
      }
    });
}

export function detectEbirDirectories(): DetectedDirectory[] {
  return getCandidateEbirDirectories().map((candidate) => {
    const resolved = path.resolve(candidate.path);
    let exists = false;
    let xmlCount = 0;
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
        exists = true;
        const subCandidates = getReturnSubfolders(resolved);
        if (subCandidates.length > 0) {
          const unique = new Set<string>();
          for (const sub of subCandidates) {
            for (const f of collectXmlFiles(sub, 0, [], 2, 400)) unique.add(f);
          }
          for (const f of collectXmlFiles(resolved, 0, [], 0, 200)) unique.add(f);
          xmlCount = unique.size;
        } else {
          xmlCount = collectXmlFiles(resolved, 0, [], 2, 400).length;
        }
      }
    } catch {
      exists = false;
      xmlCount = 0;
    }
    return {
      path: resolved,
      label: candidate.label,
      exists,
      xmlCount,
    };
  });
}

export function hashContent(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export function scanDirectoryAndSync(
  directoryOverride?: string,
  trigger: ScanLogEntry['trigger'] = 'manual'
): ScanLogEntry {
  const profile = getProfile();
  const targetRaw = (directoryOverride ?? profile.ebirDirectory ?? '').trim();

  if (!targetRaw || targetRaw.includes('\0')) {
    return addScanLog({
      directory: targetRaw || '(none)',
      trigger,
      totalFilesFound: 0,
      filedImported: 0,
      filedUpdated: 0,
      draftsExcluded: 0,
      nonMatchingTinExcluded: 0,
      invalidSkipped: 0,
      status: 'directory_not_found',
      message: 'No eBIRForms directory configured.',
    });
  }

  const resolvedInput = path.resolve(targetRaw);
  if (!fs.existsSync(resolvedInput) || !fs.statSync(resolvedInput).isDirectory()) {
    return addScanLog({
      directory: resolvedInput,
      trigger,
      totalFilesFound: 0,
      filedImported: 0,
      filedUpdated: 0,
      draftsExcluded: 0,
      nonMatchingTinExcluded: 0,
      invalidSkipped: 0,
      status: 'directory_not_found',
      message: `Directory not found: ${resolvedInput}`,
    });
  }

  // If the user selected the eBIRForms program root, scan IAF_RDO_Copy, saves, and top-level files
  // without crawling unrelated installation/template subdirectories
  const subCandidates = getReturnSubfolders(resolvedInput);
  const xmlSet = new Set<string>();
  if (subCandidates.length > 0) {
    for (const sub of subCandidates) {
      for (const f of collectXmlFiles(sub)) xmlSet.add(f);
    }
    for (const f of collectXmlFiles(resolvedInput, 0, [], 0)) xmlSet.add(f);
  } else {
    for (const f of collectXmlFiles(resolvedInput)) xmlSet.add(f);
  }
  const resolvedDir = resolvedInput;
  const xmlFiles = Array.from(xmlSet);
  const profileTin = normalizeTin(profile.tin);
  const allProfiles = listProfiles();
  const profileByTinBranch = new Map<string, { id: number; fullName: string }>();
  const profileByTin = new Map<string, { id: number; fullName: string }>();
  for (const p of allProfiles) {
    const pTin = normalizeTin(p.tin);
    if (pTin.length !== 9) continue;
    const branchKey = `${pTin}:${(p.branchCode || '00000').padStart(5, '0')}`;
    const entry = { id: p.id, fullName: p.fullName };
    if (!profileByTinBranch.has(branchKey) || p.id === profile.id) {
      profileByTinBranch.set(branchKey, entry);
    }
    if (!profileByTin.has(pTin) || p.id === profile.id) {
      profileByTin.set(pTin, entry);
    }
  }

  let filedImported = 0;
  let filedUpdated = 0;
  let draftsExcluded = 0;
  let nonMatchingTinExcluded = 0;
  let invalidSkipped = 0;

  for (const fullPath of xmlFiles) {
    try {
      const stat = fs.statSync(fullPath);
      if (stat.size > MAX_XML_BYTES) {
        invalidSkipped++;
        continue;
      }
      const content = fs.readFileSync(fullPath, 'utf8');
      const fileHash = hashContent(content);
      const mtimeIso = stat.mtime instanceof Date && Number.isFinite(stat.mtime.getTime())
        ? stat.mtime.toISOString().slice(0, 10)
        : undefined;
      const parsed = parseEbirXml(content, path.basename(fullPath), fullPath, fileHash, mtimeIso);

      if (!parsed.isValidXml) {
        invalidSkipped++;
        continue;
      }
      if (!parsed.isFiled || !parsed.record) {
        draftsExcluded++;
        continue;
      }

      let targetProfileId = profile.id;
      if (parsed.rawTin && parsed.rawTin.length === 9) {
        const matchedProfile =
          profileByTinBranch.get(`${parsed.rawTin}:${parsed.record.branchCode}`) ??
          profileByTin.get(parsed.rawTin);

        if (matchedProfile) {
          targetProfileId = matchedProfile.id;
          if (parsed.record.taxpayerName === 'Unknown Taxpayer' && matchedProfile.fullName) {
            parsed.record.taxpayerName = matchedProfile.fullName;
          }
        } else if (profile.id <= 0 || (profile.matchTinOnSync && profileTin.length === 9 && parsed.rawTin !== profileTin)) {
          nonMatchingTinExcluded++;
          continue;
        }
      }

      if (targetProfileId <= 0) {
        nonMatchingTinExcluded++;
        continue;
      }

      const action = upsertFiledReturn(parsed.record, targetProfileId);
      if (action === 'inserted') filedImported++;
      else filedUpdated++;
    } catch {
      invalidSkipped++;
    }
  }

  const message =
    xmlFiles.length === 0
      ? 'No XML or .ebir files found in directory.'
      : `Scanned ${xmlFiles.length} file(s): ${filedImported} new filed, ${filedUpdated} synced, ${draftsExcluded} unfiled draft(s) excluded` +
        (nonMatchingTinExcluded > 0 ? `, ${nonMatchingTinExcluded} different TIN excluded` : '') +
        (invalidSkipped > 0 ? `, ${invalidSkipped} invalid skipped` : '') +
        '.';

  return addScanLog({
    directory: resolvedDir,
    trigger,
    totalFilesFound: xmlFiles.length,
    filedImported,
    filedUpdated,
    draftsExcluded,
    nonMatchingTinExcluded,
    invalidSkipped,
    status: 'ok',
    message,
  });
}

export function ingestUploadedXmlFiles(
  files: { filename: string; content: string }[]
): ScanLogEntry {
  const profile = getProfile();
  const profileTin = normalizeTin(profile.tin);

  let filedImported = 0;
  let filedUpdated = 0;
  let draftsExcluded = 0;
  let nonMatchingTinExcluded = 0;
  let invalidSkipped = 0;

  for (const file of files.slice(0, 100)) {
    const safeName = path.basename(String(file.filename || 'return.xml'));
    const content = String(file.content || '');
    if (!content || Buffer.byteLength(content, 'utf8') > MAX_XML_BYTES) {
      invalidSkipped++;
      continue;
    }

    const fileHash = hashContent(content);
    const parsed = parseEbirXml(content, safeName, `uploaded://${safeName}`, fileHash);
    if (!parsed.isValidXml) {
      invalidSkipped++;
      continue;
    }
    if (!parsed.isFiled || !parsed.record) {
      draftsExcluded++;
      continue;
    }
    if (
      profile.matchTinOnSync &&
      profileTin.length === 9 &&
      parsed.rawTin &&
      parsed.rawTin.length === 9 &&
      parsed.rawTin !== profileTin
    ) {
      nonMatchingTinExcluded++;
      continue;
    }

    const action = upsertFiledReturn(parsed.record);
    if (action === 'inserted') filedImported++;
    else filedUpdated++;
  }

  return addScanLog({
    directory: 'Direct XML Upload',
    trigger: 'upload',
    totalFilesFound: files.length,
    filedImported,
    filedUpdated,
    draftsExcluded,
    nonMatchingTinExcluded,
    invalidSkipped,
    status: 'ok',
    message: `Uploaded ${files.length} file(s): ${filedImported} filed imported, ${filedUpdated} updated, ${draftsExcluded} unfiled draft(s) excluded.`,
  });
}

// Debounced filesystem watcher for automatic real-time sync
let activeWatcher: fs.FSWatcher | null = null;
let watchedDir = '';
let watchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

export function refreshDirectoryWatcher(): void {
  const profile = getProfile();
  const target = profile.ebirDirectory ? path.resolve(profile.ebirDirectory) : '';

  if (!profile.autoSyncEnabled || !target || !fs.existsSync(target)) {
    if (activeWatcher) {
      activeWatcher.close();
      activeWatcher = null;
      watchedDir = '';
    }
    return;
  }

  if (watchedDir === target && activeWatcher) return;

  if (activeWatcher) {
    activeWatcher.close();
    activeWatcher = null;
  }

  try {
    activeWatcher = fs.watch(target, { recursive: process.platform === 'win32' }, (_eventType, filename) => {
      if (!filename) return;
      const lower = filename.toLowerCase();
      if (!lower.endsWith('.xml') && !lower.endsWith('.ebir')) return;

      if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
      watchDebounceTimer = setTimeout(() => {
        scanDirectoryAndSync(target, 'auto_watch');
      }, 600);
    });
    watchedDir = target;
  } catch {
    activeWatcher = null;
    watchedDir = '';
  }
}
