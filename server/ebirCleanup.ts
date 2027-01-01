/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Real, non-simulated discovery and deletion of eBIRForms profile entries
 * and taxpayer XML/return files on disk.
 */

import fs from 'node:fs';
import path from 'node:path';
import { normalizeTin } from '../shared/birForms.ts';
import type { EbirMatchedFile } from '../shared/types.ts';
import { removeTaxpayerFromStructuredFile } from './ebirProfileFormat.ts';

const MAX_SCAN_DEPTH = 3;
const MAX_SCAN_FILES = 2000;
const MAX_FILE_READ_BYTES = 5 * 1024 * 1024; // 5 MB

const PROFILE_DIR_NAMES = new Set(['profile', 'profiles', 'taxpayer', 'taxpayers']);
const SUPPORTED_EXTENSIONS = new Set([
  '.xml',
  '.ebir',
  '.json',
  '.ini',
  '.properties',
  '.csv',
  '.tsv',
  '.dat',
  '.cfg',
  '.txt',
]);
const SHARED_RECORD_TAGS = [
  'TaxpayerProfile',
  'taxpayerProfile',
  'taxpayer_profile',
  'profile',
  'Profile',
  'taxpayer',
  'Taxpayer',
  'record',
  'Record',
  'item',
  'Item',
  'row',
  'Row',
];

function isRealRegularFile(filePath: string): boolean {
  try {
    const stat = fs.lstatSync(filePath);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function isVirtualSourcePath(sourcePath: string): boolean {
  if (!sourcePath) return true;
  const lower = sourcePath.toLowerCase();
  return (
    lower.startsWith('manual://') ||
    lower.startsWith('uploaded://') ||
    lower.includes('\0')
  );
}

/**
 * Formats a 9-digit TIN into a regex matching common eBIRForms representations:
 * 123456789, 123-456-789, 123 456 789 (optionally followed by a 3-5 digit branch code)
 */
function buildTinRegex(tin9: string): RegExp {
  const a = tin9.slice(0, 3);
  const b = tin9.slice(3, 6);
  const c = tin9.slice(6, 9);
  return new RegExp(
    `(?<!\\d)${a}[-\\s]?${b}[-\\s]?${c}(?:[-\\s]?\\d{3,5})?(?!\\d)`,
    'i'
  );
}

/**
 * Checks whether a filename clearly begins with or contains the exact 9-digit TIN
 * (e.g. `12345678900000-1701Q-03312026.xml` or `123-456-789.xml`).
 */
export function filenameMatchesTin(filename: string, tin9: string): boolean {
  if (tin9.length !== 9) return false;
  return buildTinRegex(tin9).test(filename);
}

/**
 * Extracts all unique 9-digit TIN values found inside XML/text tags like
 * <tin>, <TIN>, <txtTIN>, <txtTin>, <tin_no>, <tinNumber>, or `tin=` attributes.
 */
export function extractTinsFromText(content: string): string[] {
  const found = new Set<string>();
  const tagRegex =
    /<[^>\s/]*(?:tin|TIN)[^>\s/]*>([^<]{9,24})<\/[^>\s]*>|(?:tin|TIN|txtTIN)\s*=\s*["']([^"']{9,24})["']/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(content)) !== null) {
    const raw = (m[1] ?? m[2] ?? '').trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 14) {
      const tin9 = digits.slice(0, 9);
      if (tin9 !== '000000000') {
        found.add(tin9);
      }
    }
  }

  // Also detect split eBIRForms profile XML fields: <div>tin1=913tin1=</div><div>tin2=586tin2=</div><div>tin3=598tin3=</div>
  const t1 = /<div>(?:confirm)?tin1=(\d{3})(?:confirm)?tin1=<\/div>/i.exec(content)?.[1];
  const t2 = /<div>(?:confirm)?tin2=(\d{3})(?:confirm)?tin2=<\/div>/i.exec(content)?.[1];
  const t3 = /<div>(?:confirm)?tin3=(\d{3})(?:confirm)?tin3=<\/div>/i.exec(content)?.[1];
  if (t1 && t2 && t3) {
    const combined = `${t1}${t2}${t3}`;
    if (combined !== '000000000') {
      found.add(combined);
    }
  }

  return Array.from(found);
}

/**
 * Attempts to detect whether an XML file is a shared multi-profile registry containing
 * multiple taxpayer blocks, and returns updated XML with ONLY the target TIN's block(s) removed.
 */
export function removeTaxpayerEntriesFromSharedXml(
  content: string,
  targetTin9: string
): {
  isSharedContainer: boolean;
  removedCount: number;
  updatedContent: string;
  remainingEntries: number;
} {
  if (targetTin9.length !== 9) {
    return { isSharedContainer: false, removedCount: 0, updatedContent: content, remainingEntries: 0 };
  }

  for (const tag of SHARED_RECORD_TAGS) {
    const blockRegex = new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const matches = content.match(blockRegex);
    if (!matches || matches.length < 2) continue;

    // Confirm this repeated tag actually wraps taxpayer TIN records
    const blocksWithTin = matches.filter((b) => extractTinsFromText(b).length > 0);
    if (blocksWithTin.length < 2) continue;

    let removedCount = 0;
    let remainingEntries = 0;
    const updatedContent = content.replace(blockRegex, (block) => {
      const blockTins = extractTinsFromText(block);
      if (blockTins.includes(targetTin9)) {
        // Only remove if this block doesn't somehow contain another TIN
        const others = blockTins.filter((t) => t !== targetTin9);
        if (others.length === 0) {
          removedCount++;
          return '';
        }
      }
      remainingEntries++;
      return block;
    });

    if (removedCount > 0) {
      // Collapse blank lines left behind by removed entries
      const cleaned = updatedContent.replace(/\r?\n[ \t]*\r?\n([ \t]*\r?\n)+/g, '\n');
      return {
        isSharedContainer: true,
        removedCount,
        updatedContent: cleaned,
        remainingEntries,
      };
    }
  }

  return { isSharedContainer: false, removedCount: 0, updatedContent: content, remainingEntries: 0 };
}

function isProfileDirectoryOrFilename(fullPath: string): boolean {
  const parts = fullPath.split(/[\\/]/).map((p) => p.toLowerCase());
  const base = parts[parts.length - 1] ?? '';
  if (base.includes('profile') || base.includes('taxpayer')) return true;
  return parts.slice(0, -1).some((p) => PROFILE_DIR_NAMES.has(p));
}

function collectCandidateFiles(rootDir: string, depth = 0, out: string[] = []): string[] {
  if (depth > MAX_SCAN_DEPTH || out.length >= MAX_SCAN_FILES) return out;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return out;
  }

  for (const entry of entries) {
    if (out.length >= MAX_SCAN_FILES) break;
    if (entry.isSymbolicLink()) continue;
    const full = path.resolve(rootDir, entry.name);
    if (!full.startsWith(rootDir + path.sep)) continue;

    if (entry.isDirectory()) {
      collectCandidateFiles(full, depth + 1, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        out.push(full);
      }
    }
  }
  return out;
}

export interface FindEbirFilesOptions {
  tin: string;
  ebirDirectory: string;
  candidateDirectories: string[];
  recordedSourcePaths: string[];
  protectedTins: Set<string>;
}

export interface FindEbirFilesResult {
  ebirDirectoryExists: boolean;
  files: EbirMatchedFile[];
  skippedProtectedCount: number;
}

/**
 * Discovers real eBIRForms profile files, shared profile registries, and taxpayer XML
 * return files on disk matching the given taxpayer profile.
 */
export function findMatchingEbirFiles(opts: FindEbirFilesOptions): FindEbirFilesResult {
  const tin9 = normalizeTin(opts.tin);
  const hasValidTin = tin9.length === 9;
  const matchedMap = new Map<string, EbirMatchedFile>();
  let skippedProtectedCount = 0;

  // Check recorded directory existence
  const primaryDir = (opts.ebirDirectory || '').trim();
  const primaryExists =
    Boolean(primaryDir) &&
    !primaryDir.includes('\0') &&
    fs.existsSync(path.resolve(primaryDir)) &&
    (() => {
      try {
        return fs.statSync(path.resolve(primaryDir)).isDirectory();
      } catch {
        return false;
      }
    })();

  // 1. Check exact recorded source_path values from filed_returns
  for (const rawSource of opts.recordedSourcePaths) {
    if (isVirtualSourcePath(rawSource)) continue;
    const resolved = path.resolve(rawSource);
    if (!isRealRegularFile(resolved)) continue;
    const ext = path.extname(resolved).toLowerCase();
    if (!ext || !SUPPORTED_EXTENSIONS.has(ext)) continue;

    try {
      const stat = fs.statSync(resolved);
      if (stat.size <= MAX_FILE_READ_BYTES) {
        const content = fs.readFileSync(resolved, 'utf8');
        const tins = extractTinsFromText(content);
        if (tins.some((t) => opts.protectedTins.has(t))) {
          skippedProtectedCount++;
          continue;
        }
        if (hasValidTin && tins.length > 0 && !tins.includes(tin9)) {
          continue;
        }
      }
      matchedMap.set(resolved, {
        path: resolved,
        filename: path.basename(resolved),
        kind: isProfileDirectoryOrFilename(resolved) ? 'profile_file' : 'return_xml',
        sizeBytes: stat.size,
        matchedBy: 'source_path',
      });
    } catch {
      // Ignore unreadable files
    }
  }

  // 2. Scan real eBIRForms directories ONLY if profile has a valid 9-digit TIN
  const dirsToScan = new Set<string>();
  if (primaryExists) dirsToScan.add(path.resolve(primaryDir));
  for (const cand of opts.candidateDirectories) {
    if (!cand || cand.includes('\0')) continue;
    const resolved = path.resolve(cand);
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
        dirsToScan.add(resolved);
      }
    } catch {
      // Ignore inaccessible directories
    }
  }

  let anyDirExists = primaryExists || dirsToScan.size > 0;

  if (hasValidTin && dirsToScan.size > 0) {
    for (const dir of dirsToScan) {
      const files = collectCandidateFiles(dir);
      for (const fullPath of files) {
        if (matchedMap.has(fullPath)) continue;
        if (!isRealRegularFile(fullPath)) continue;

        let stat: fs.Stats;
        try {
          stat = fs.statSync(fullPath);
        } catch {
          continue;
        }
        if (stat.size > MAX_FILE_READ_BYTES) continue;

        const baseName = path.basename(fullPath);
        const nameHit = filenameMatchesTin(baseName, tin9);
        const isProfileFile = isProfileDirectoryOrFilename(fullPath);

        // Only read contents if filename matches TIN, or it's an XML/profile candidate
        const ext = path.extname(baseName).toLowerCase();
        if (!nameHit && !isProfileFile && ext !== '.xml' && ext !== '.ebir') {
          continue;
        }

        let content: string;
        try {
          content = fs.readFileSync(fullPath, 'utf8');
        } catch {
          continue;
        }

        const tinsInFile = extractTinsFromText(content);
        const contentHit = tinsInFile.includes(tin9) || buildTinRegex(tin9).test(content);

        if (!nameHit && !contentHit) continue;

        // Check if this is a shared multi-taxpayer profile file (XML or JSON/delimited)
        if (isProfileFile || tinsInFile.length > 1) {
          const sharedCheck = removeTaxpayerEntriesFromSharedXml(content, tin9);
          if (sharedCheck.isSharedContainer && sharedCheck.removedCount > 0) {
            matchedMap.set(fullPath, {
              path: fullPath,
              filename: baseName,
              kind: 'profile_entry',
              sizeBytes: stat.size,
              matchedBy: 'profile_entry_xml',
            });
            continue;
          }
          const structCheck = removeTaxpayerFromStructuredFile(fullPath, tin9);
          if (structCheck.handled && structCheck.removedCount > 0 && structCheck.remainingEntries > 0) {
            matchedMap.set(fullPath, {
              path: fullPath,
              filename: baseName,
              kind: 'profile_entry',
              sizeBytes: stat.size,
              matchedBy: 'profile_entry_xml',
            });
            continue;
          }
        }

        // Guard: never delete a file that belongs to another remaining taxpayer profile
        const otherTins = tinsInFile.filter((t) => t !== tin9);
        if (otherTins.some((t) => opts.protectedTins.has(t))) {
          skippedProtectedCount++;
          continue;
        }
        // If multiple distinct TINs appear and we couldn't isolate the entry cleanly, do NOT delete the whole file
        if (otherTins.length > 0) {
          skippedProtectedCount++;
          continue;
        }

        matchedMap.set(fullPath, {
          path: fullPath,
          filename: baseName,
          kind: isProfileFile ? 'profile_file' : 'return_xml',
          sizeBytes: stat.size,
          matchedBy: 'tin_match',
        });
      }
    }
  }

  return {
    ebirDirectoryExists: anyDirExists,
    files: Array.from(matchedMap.values()).sort((a, b) => a.path.localeCompare(b.path)),
    skippedProtectedCount,
  };
}

export interface ExecuteEbirCleanupResult {
  ebirFilesDeleted: number;
  ebirEntriesRemoved: number;
  deletedPaths: string[];
  updatedPaths: string[];
  failedPaths: { path: string; error: string }[];
}

/**
 * Executes real filesystem deletions / shared-XML entry removals for matched eBIRForms files.
 */
export function executeEbirCleanup(
  matchedFiles: EbirMatchedFile[],
  tin: string
): ExecuteEbirCleanupResult {
  const tin9 = normalizeTin(tin);
  let ebirFilesDeleted = 0;
  let ebirEntriesRemoved = 0;
  const deletedPaths: string[] = [];
  const updatedPaths: string[] = [];
  const failedPaths: { path: string; error: string }[] = [];

  for (const file of matchedFiles) {
    if (!isRealRegularFile(file.path)) {
      failedPaths.push({ path: file.path, error: 'File no longer exists or is not a regular file.' });
      continue;
    }

    try {
      if (file.kind === 'profile_entry' && tin9.length === 9) {
        const content = fs.readFileSync(file.path, 'utf8');
        const result = removeTaxpayerEntriesFromSharedXml(content, tin9);
        if (result.isSharedContainer && result.removedCount > 0) {
          if (result.remainingEntries === 0) {
            fs.unlinkSync(file.path);
            ebirFilesDeleted++;
            ebirEntriesRemoved += result.removedCount;
            deletedPaths.push(file.path);
          } else {
            fs.writeFileSync(file.path, result.updatedContent, 'utf8');
            ebirEntriesRemoved += result.removedCount;
            updatedPaths.push(file.path);
          }
          continue;
        }
        const structResult = removeTaxpayerFromStructuredFile(file.path, tin9);
        if (structResult.handled && structResult.removedCount > 0) {
          if (structResult.remainingEntries === 0) {
            fs.unlinkSync(file.path);
            ebirFilesDeleted++;
            ebirEntriesRemoved += structResult.removedCount;
            deletedPaths.push(file.path);
          } else {
            fs.writeFileSync(file.path, structResult.updatedContent, 'utf8');
            ebirEntriesRemoved += structResult.removedCount;
            updatedPaths.push(file.path);
          }
          continue;
        }
        // If structure no longer matches cleanly, skip rather than corrupting file
        failedPaths.push({
          path: file.path,
          error: 'Shared profile file structure could not be safely edited.',
        });
        continue;
      }

      // Single-taxpayer file (return XML or dedicated profile file): real unlink
      fs.unlinkSync(file.path);
      ebirFilesDeleted++;
      deletedPaths.push(file.path);
    } catch (err) {
      failedPaths.push({
        path: file.path,
        error: err instanceof Error ? err.message : 'Unable to delete file.',
      });
    }
  }

  return {
    ebirFilesDeleted,
    ebirEntriesRemoved,
    deletedPaths,
    updatedPaths,
    failedPaths,
  };
}
