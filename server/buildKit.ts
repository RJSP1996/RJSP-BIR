/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure-Node Windows Build Kit ZIP generator (zero external dependencies).
 * Strictly allowlists source files, built dist/, icons, Electron shell, and
 * Windows .bat/.ps1 scripts. Never includes .env, SQLite DBs, or user data.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ARCHIVE_PREFIX = 'RJSP-BIR-Build-Kit';

const INCLUDE_FILES = [
  'BUILD_INSTALLER.bat',
  'BUILD_WINDOWS.md',
  'electron-builder.yml',
  'index.html',
  'metadata.json',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'server.ts',
];

const INCLUDE_DIRS = [
  'build',
  'dist',
  'dist-server',
  'electron',
  'public',
  'scripts',
  'server',
  'shared',
  'src',
];

const EXCLUDE_NAMES = new Set(['.DS_Store', 'Thumbs.db', '__pycache__']);

// Precomputed IEEE CRC32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getUTCFullYear());
  const dosDate =
    ((year - 1980) << 9) |
    ((date.getUTCMonth() + 1) << 5) |
    date.getUTCDate();
  const dosTime =
    (date.getUTCHours() << 11) |
    (date.getUTCMinutes() << 5) |
    Math.floor(date.getUTCSeconds() / 2);
  return { dosTime, dosDate };
}

interface ZipEntry {
  name: string;
  data: Buffer;
  mtime: Date;
}

export function createZipBuffer(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });
    const useDeflate = compressed.length < uncompressed.length;
    const payload = useDeflate ? compressed : uncompressed;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(uncompressed);
    const { dosTime, dosDate } = toDosTimeDate(entry.mtime);

    // Local file header (30 bytes + filename)
    const local = Buffer.allocUnsafe(30);
    local.writeUInt32LE(0x04034b50, 0); // signature
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(uncompressed.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28); // extra len

    localParts.push(local, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const central = Buffer.allocUnsafe(46);
    central.writeUInt32LE(0x02014b50, 0); // signature
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8); // UTF-8 flag
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(uncompressed.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra len
    central.writeUInt16LE(0, 32); // comment len
    central.writeUInt16LE(0, 34); // disk start
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(offset, 42); // relative offset

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);

  // End of central directory record (22 bytes)
  const eocd = Buffer.allocUnsafe(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk num
  eocd.writeUInt16LE(0, 6); // disk with central dir
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function toCrlf(data: Buffer): Buffer {
  const normalized = data.toString('utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n/g, '\r\n');
  return Buffer.from(normalized, 'utf8');
}

function shouldIncludeFile(relPath: string): boolean {
  const parts = relPath.split(/[\\/]/);
  for (const part of parts) {
    if (EXCLUDE_NAMES.has(part) || part.endsWith('.sqlite') || part.endsWith('.env')) {
      return false;
    }
  }
  return true;
}

function collectFiles(rootDir: string, dirRel: string, out: string[]): void {
  const absDir = path.join(rootDir, dirRel);
  if (!fs.existsSync(absDir)) return;
  const items = fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const item of items) {
    if (item.isSymbolicLink()) continue;
    if (EXCLUDE_NAMES.has(item.name)) continue;
    const rel = path.posix.join(dirRel.replace(/\\/g, '/'), item.name);
    if (item.isDirectory()) {
      collectFiles(rootDir, rel, out);
    } else if (item.isFile() && shouldIncludeFile(rel)) {
      out.push(rel);
    }
  }
}

export const BUILD_KIT_FILENAME = 'RJSP-BIR-Windows-Build-Kit.zip';

let cachedArchive: { buffer: Buffer; generatedAt: string; fileCount: number } | null = null;

export function getBuildKitZipPath(rootDir: string = process.cwd()): string {
  return path.resolve(rootDir, 'build-kit', BUILD_KIT_FILENAME);
}

export function buildOrGetBuildKitArchive(
  rootDir: string = process.cwd(),
  forceRebuild: boolean = false
): { buffer: Buffer; generatedAt: string; fileCount: number } {
  if (cachedArchive && !forceRebuild && cachedArchive.buffer.length > 50_000) {
    return cachedArchive;
  }

  const zipPath = getBuildKitZipPath(rootDir);
  if (!forceRebuild && fs.existsSync(zipPath)) {
    const stat = fs.statSync(zipPath);
    if (stat.size > 50_000) {
      const buf = fs.readFileSync(zipPath);
      if (buf[0] === 0x50 && buf[1] === 0x4b) {
        cachedArchive = {
          buffer: buf,
          generatedAt: stat.mtime.toISOString(),
          fileCount: 0,
        };
        return cachedArchive;
      }
    }
  }

  const relFiles: string[] = [];
  for (const rel of INCLUDE_FILES) {
    const full = path.join(rootDir, rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      relFiles.push(rel);
    }
  }
  for (const dir of INCLUDE_DIRS) {
    collectFiles(rootDir, dir, relFiles);
  }

  let version = '1.0.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    if (typeof pkg.version === 'string' && pkg.version) version = pkg.version;
  } catch {
    // Keep default version
  }

  const now = new Date();
  const entries: ZipEntry[] = relFiles.map((rel) => {
    const full = path.join(rootDir, rel);
    const stat = fs.statSync(full);
    const raw = fs.readFileSync(full);
    const data = rel.toLowerCase().endsWith('.bat') ? toCrlf(raw) : raw;
    return {
      name: `${ARCHIVE_PREFIX}/${rel}`,
      data,
      mtime: stat.mtime,
    };
  });

  // Guarantee Windows installer icons exist inside build/ even when build/ is gitignored
  const fallbackIcons: Array<[string, string]> = [
    ['build/icon.ico', 'public/favicon.ico'],
    ['build/icons/icon-32.png', 'public/icon-32.png'],
    ['build/icons/icon-128.png', 'public/icon-128.png'],
    ['build/icons/icon-256.png', 'public/icon-256.png'],
  ];
  for (const [targetRel, sourceRel] of fallbackIcons) {
    if (relFiles.includes(targetRel)) continue;
    const sourceFull = path.join(rootDir, sourceRel);
    if (fs.existsSync(sourceFull) && fs.statSync(sourceFull).isFile()) {
      const stat = fs.statSync(sourceFull);
      entries.push({
        name: `${ARCHIVE_PREFIX}/${targetRel}`,
        data: fs.readFileSync(sourceFull),
        mtime: stat.mtime,
      });
      relFiles.push(targetRel);
    }
  }

  const manifestLines = [
    'RJSP BIR — Windows Build Kit Manifest',
    `Version: ${version}`,
    `Generated (UTC): ${now.toISOString()}`,
    'Author: RJSP (Rodney Jan S. Parian)',
    '',
    'HOW TO BUILD THE WINDOWS INSTALLER (.exe):',
    '1. Extract this zip archive completely to a Windows folder.',
    '2. Double-click BUILD_INSTALLER.bat (or run scripts\\build-win.bat).',
    '3. Wait for the build script to finish.',
    `4. Find the standalone installer at: release\\RJSP-BIR-Setup-${version}.exe`,
    '',
    'NOTE ON WINDOWS RUNTIME BINARIES & DLLS:',
    'Because this kit is exported from the Linux Web Preview environment,',
    'platform-specific Windows binaries (Electron executable, Chromium DLLs,',
    'portable Node.js 22 runtime, and NSIS compiler) are automatically downloaded',
    'and bundled into the final .exe installer by BUILD_INSTALLER.bat on Windows.',
    'No personal data, .env files, or local SQLite tax records are included.',
    '',
    `BUNDLED FILES (${relFiles.length}):`,
    ...relFiles.map((f) => `  - ${f}`),
    '',
  ];
  entries.push({
    name: `${ARCHIVE_PREFIX}/KIT_MANIFEST.txt`,
    data: toCrlf(Buffer.from(manifestLines.join('\n'), 'utf8')),
    mtime: now,
  });

  const buffer = createZipBuffer(entries);

  try {
    const outDir = path.dirname(zipPath);
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(zipPath, buffer);
  } catch {
    // Non-fatal if filesystem is read-only; buffer is still valid in memory
  }

  cachedArchive = {
    buffer,
    generatedAt: now.toISOString(),
    fileCount: relFiles.length + 1,
  };
  return cachedArchive;
}
