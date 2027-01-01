/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  computeAnnualComplianceCalendar,
  computeUpcomingObligations,
  formatTin,
  normalizeEbirIndividualName,
  normalizeFormCode,
  normalizeTin,
} from '../shared/birForms.ts';
import type {
  AccentTheme,
  AppSettings,
  FiledReturn,
  FilingObligation,
  ProfileComplianceOverview,
  ProfileDeletePreview,
  ProfileDeleteResult,
  ProfileSummary,
  ProfileUnfiledForm,
  ReturnAttachment,
  SavingsEntry,
  SavingsTarget,
  ScanLogEntry,
  TaxpayerClassification,
  TaxpayerProfile,
  TaxRegime,
  VatStatus,
} from '../shared/types.ts';
import { attachmentFileExists, deleteAttachmentFile } from './attachments.ts';
import { executeEbirCleanup, findMatchingEbirFiles } from './ebirCleanup.ts';

const DEFAULT_DATA_DIR = process.env.RJSP_BIR_DATA_DIR
  ? path.resolve(process.env.RJSP_BIR_DATA_DIR)
  : path.resolve(process.cwd(), 'data');

export const DB_PATH = path.join(DEFAULT_DATA_DIR, 'rjsp-bir.sqlite');

let dbInstance: DatabaseSync | null = null;

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function tableHasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return cols.some((c) => c.name === column);
}

function tableExists(db: DatabaseSync, table: string): boolean {
  const row = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .get(table);
  return Boolean(row);
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureDir(DEFAULT_DATA_DIR);
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  dbInstance = db;
  return db;
}

function createBlankProfileRow(db: DatabaseSync, partial?: Partial<TaxpayerProfile>): number {
  const now = new Date().toISOString();
  const defaultDir =
    partial?.ebirDirectory !== undefined
      ? partial.ebirDirectory.trim()
      : fs.existsSync('C:\\eBIRForms')
        ? 'C:\\eBIRForms'
        : '';

  const requiredForms = Array.isArray(partial?.requiredForms)
    ? Array.from(new Set(partial.requiredForms.map((c) => normalizeFormCode(String(c))).filter(Boolean)))
    : [];

  let tin = partial?.tin ? formatTin(String(partial.tin)) : '';
  if (tin === 'Not set') tin = '';

  const branchCode = partial?.branchCode
    ? String(partial.branchCode).replace(/\D/g, '').padStart(5, '0').slice(0, 5)
    : '00000';

  const result = db
    .prepare(`
      INSERT INTO profiles (
        full_name, trade_name, tin, branch_code, rdo_code, rdo_name,
        classification, tax_regime, vat_status, line_of_business, psic_code,
        registration_date, street_address, barangay, city_municipality,
        province, zip_code, email, contact_number, required_forms_json,
        ebir_directory, auto_sync_enabled, match_tin_on_sync, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?
      )
    `)
    .run(
      String(partial?.classification ?? 'Individual - Self-Employed / Professional').startsWith('Non-Individual')
        ? (partial?.fullName ?? '').trim()
        : normalizeEbirIndividualName(partial?.fullName ?? ''),
      (partial?.tradeName ?? '').trim(),
      tin,
      branchCode,
      (partial?.rdoCode ?? '').trim(),
      (partial?.rdoName ?? '').trim(),
      partial?.classification ?? 'Individual - Self-Employed / Professional',
      partial?.taxRegime ?? '8_percent',
      partial?.vatStatus ?? 'Non-VAT (8% Option)',
      (partial?.lineOfBusiness ?? '').trim(),
      (partial?.psicCode ?? '').trim(),
      (partial?.registrationDate ?? '').trim(),
      (partial?.streetAddress ?? '').trim(),
      (partial?.barangay ?? '').trim(),
      (partial?.cityMunicipality ?? '').trim(),
      (partial?.province ?? '').trim(),
      (partial?.zipCode ?? '').trim(),
      (partial?.email ?? '').trim(),
      (partial?.contactNumber ?? '').trim(),
      JSON.stringify(requiredForms),
      defaultDir,
      partial?.autoSyncEnabled === false ? 0 : 1,
      partial?.matchTinOnSync === false ? 0 : 1,
      now
    );

  return Number(result.lastInsertRowid);
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL DEFAULT '',
      trade_name TEXT NOT NULL DEFAULT '',
      tin TEXT NOT NULL DEFAULT '',
      branch_code TEXT NOT NULL DEFAULT '00000',
      rdo_code TEXT NOT NULL DEFAULT '',
      rdo_name TEXT NOT NULL DEFAULT '',
      classification TEXT NOT NULL,
      tax_regime TEXT NOT NULL,
      vat_status TEXT NOT NULL,
      line_of_business TEXT NOT NULL DEFAULT '',
      psic_code TEXT NOT NULL DEFAULT '',
      registration_date TEXT NOT NULL DEFAULT '',
      street_address TEXT NOT NULL DEFAULT '',
      barangay TEXT NOT NULL DEFAULT '',
      city_municipality TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL DEFAULT '',
      zip_code TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      contact_number TEXT NOT NULL DEFAULT '',
      required_forms_json TEXT NOT NULL DEFAULT '[]',
      ebir_directory TEXT NOT NULL DEFAULT '',
      auto_sync_enabled INTEGER NOT NULL DEFAULT 1,
      match_tin_on_sync INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS filed_returns (
      id TEXT PRIMARY KEY,
      profile_id INTEGER NOT NULL DEFAULT 1,
      source_file TEXT NOT NULL,
      source_path TEXT NOT NULL,
      source_type TEXT NOT NULL,
      file_hash TEXT NOT NULL,
      form_code TEXT NOT NULL,
      form_version TEXT NOT NULL DEFAULT 'v7.9',
      tin TEXT NOT NULL DEFAULT '',
      branch_code TEXT NOT NULL DEFAULT '00000',
      taxpayer_name TEXT NOT NULL DEFAULT '',
      return_period TEXT NOT NULL,
      period_end_date TEXT NOT NULL,
      taxable_year INTEGER NOT NULL,
      date_filed TEXT NOT NULL,
      confirmation_number TEXT NOT NULL,
      gross_sales REAL NOT NULL DEFAULT 0,
      taxable_income REAL NOT NULL DEFAULT 0,
      tax_due REAL NOT NULL DEFAULT 0,
      tax_credits REAL NOT NULL DEFAULT 0,
      penalties REAL NOT NULL DEFAULT 0,
      amount_payable REAL NOT NULL DEFAULT 0,
      amount_paid REAL NOT NULL DEFAULT 0,
      filing_status TEXT NOT NULL DEFAULT 'FILED',
      notes TEXT NOT NULL DEFAULT '',
      synced_at TEXT NOT NULL,
      UNIQUE(profile_id, file_hash)
    );

    CREATE TABLE IF NOT EXISTS savings_entries (
      id TEXT PRIMARY KEY,
      profile_id INTEGER NOT NULL DEFAULT 1,
      entry_type TEXT NOT NULL CHECK (entry_type IN ('deposit', 'withdrawal', 'tax_payment')),
      form_code TEXT NOT NULL,
      taxable_period TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount >= 0),
      entry_date TEXT NOT NULL,
      reference TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_savings_date
      ON savings_entries (entry_date DESC);

    CREATE TABLE IF NOT EXISTS savings_targets (
      id TEXT PRIMARY KEY,
      profile_id INTEGER NOT NULL DEFAULT 1,
      form_code TEXT NOT NULL,
      taxable_period TEXT NOT NULL,
      due_date TEXT NOT NULL,
      target_amount REAL NOT NULL CHECK (target_amount >= 0),
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scan_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id INTEGER NOT NULL DEFAULT 1,
      scanned_at TEXT NOT NULL,
      directory TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      total_files_found INTEGER NOT NULL DEFAULT 0,
      filed_imported INTEGER NOT NULL DEFAULT 0,
      filed_updated INTEGER NOT NULL DEFAULT 0,
      drafts_excluded INTEGER NOT NULL DEFAULT 0,
      non_matching_tin_excluded INTEGER NOT NULL DEFAULT 0,
      invalid_skipped INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      message TEXT NOT NULL
    );
  `);

  // Safe migration for existing v1 databases (single taxpayer_profile + no profile_id columns)
  if (!tableHasColumn(db, 'filed_returns', 'profile_id')) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      ALTER TABLE filed_returns RENAME TO filed_returns_legacy;
      CREATE TABLE filed_returns (
        id TEXT PRIMARY KEY,
        profile_id INTEGER NOT NULL DEFAULT 1,
        source_file TEXT NOT NULL,
        source_path TEXT NOT NULL,
        source_type TEXT NOT NULL,
        file_hash TEXT NOT NULL,
        form_code TEXT NOT NULL,
        form_version TEXT NOT NULL DEFAULT 'v7.9',
        tin TEXT NOT NULL DEFAULT '',
        branch_code TEXT NOT NULL DEFAULT '00000',
        taxpayer_name TEXT NOT NULL DEFAULT '',
        return_period TEXT NOT NULL,
        period_end_date TEXT NOT NULL,
        taxable_year INTEGER NOT NULL,
        date_filed TEXT NOT NULL,
        confirmation_number TEXT NOT NULL,
        gross_sales REAL NOT NULL DEFAULT 0,
        taxable_income REAL NOT NULL DEFAULT 0,
        tax_due REAL NOT NULL DEFAULT 0,
        tax_credits REAL NOT NULL DEFAULT 0,
        penalties REAL NOT NULL DEFAULT 0,
        amount_payable REAL NOT NULL DEFAULT 0,
        amount_paid REAL NOT NULL DEFAULT 0,
        filing_status TEXT NOT NULL DEFAULT 'FILED',
        notes TEXT NOT NULL DEFAULT '',
        synced_at TEXT NOT NULL,
        UNIQUE(profile_id, file_hash)
      );
      INSERT INTO filed_returns (
        id, profile_id, source_file, source_path, source_type, file_hash, form_code, form_version,
        tin, branch_code, taxpayer_name, return_period, period_end_date, taxable_year, date_filed,
        confirmation_number, gross_sales, taxable_income, tax_due, tax_credits, penalties,
        amount_payable, amount_paid, filing_status, notes, synced_at
      )
      SELECT
        id, 1, source_file, source_path, source_type, file_hash, form_code, form_version,
        tin, branch_code, taxpayer_name, return_period, period_end_date, taxable_year, date_filed,
        confirmation_number, gross_sales, taxable_income, tax_due, tax_credits, penalties,
        amount_payable, amount_paid, filing_status, notes, synced_at
      FROM filed_returns_legacy;
      DROP TABLE filed_returns_legacy;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // Ensure return_attachments is created AFTER filed_returns migration so its FK always points to filed_returns
  db.exec(`
    CREATE TABLE IF NOT EXISTS return_attachments (
      id TEXT PRIMARY KEY,
      return_id TEXT NOT NULL,
      profile_id INTEGER NOT NULL DEFAULT 1,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      storage_name TEXT NOT NULL,
      uploaded_at TEXT NOT NULL,
      FOREIGN KEY (return_id) REFERENCES filed_returns(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_attachments_return
      ON return_attachments (return_id);
  `);

  // Self-heal any DB where SQLite previously rewrote the FK target to filed_returns_legacy
  const attSchema = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'return_attachments'`)
    .get() as { sql?: string } | undefined;
  if (attSchema?.sql && attSchema.sql.includes('filed_returns_legacy')) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      ALTER TABLE return_attachments RENAME TO return_attachments_broken;
      CREATE TABLE return_attachments (
        id TEXT PRIMARY KEY,
        return_id TEXT NOT NULL,
        profile_id INTEGER NOT NULL DEFAULT 1,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        storage_name TEXT NOT NULL,
        uploaded_at TEXT NOT NULL,
        FOREIGN KEY (return_id) REFERENCES filed_returns(id) ON DELETE CASCADE
      );
      INSERT INTO return_attachments (id, return_id, profile_id, filename, mime_type, size_bytes, storage_name, uploaded_at)
      SELECT id, return_id, profile_id, filename, mime_type, size_bytes, storage_name, uploaded_at
      FROM return_attachments_broken;
      DROP TABLE return_attachments_broken;
      CREATE INDEX IF NOT EXISTS idx_attachments_return
        ON return_attachments (return_id);
      PRAGMA foreign_keys = ON;
    `);
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_returns_form_year
      ON filed_returns (profile_id, form_code, taxable_year);
    CREATE INDEX IF NOT EXISTS idx_returns_date_filed
      ON filed_returns (profile_id, date_filed DESC);
  `);

  if (!tableHasColumn(db, 'savings_entries', 'profile_id')) {
    db.exec(`ALTER TABLE savings_entries ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1;`);
  }
  if (!tableHasColumn(db, 'savings_targets', 'profile_id')) {
    db.exec(`ALTER TABLE savings_targets ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1;`);
  }
  if (!tableHasColumn(db, 'scan_logs', 'profile_id')) {
    db.exec(`ALTER TABLE scan_logs ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1;`);
  }

  // Migrate single taxpayer_profile row into profiles if profiles is empty
  const profileCountRow = db.prepare('SELECT COUNT(*) as cnt FROM profiles').get() as { cnt: number };
  if (Number(profileCountRow.cnt) === 0) {
    if (tableExists(db, 'taxpayer_profile')) {
      const legacy = db.prepare('SELECT * FROM taxpayer_profile WHERE id = 1').get() as
        | Record<string, unknown>
        | undefined;
      if (legacy) {
        db.prepare(`
          INSERT INTO profiles (
            id, full_name, trade_name, tin, branch_code, rdo_code, rdo_name,
            classification, tax_regime, vat_status, line_of_business, psic_code,
            registration_date, street_address, barangay, city_municipality,
            province, zip_code, email, contact_number, required_forms_json,
            ebir_directory, auto_sync_enabled, match_tin_on_sync, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          1,
          String(legacy.full_name ?? ''),
          String(legacy.trade_name ?? ''),
          String(legacy.tin ?? ''),
          String(legacy.branch_code ?? '00000'),
          String(legacy.rdo_code ?? ''),
          String(legacy.rdo_name ?? ''),
          String(legacy.classification ?? 'Individual - Self-Employed / Professional'),
          String(legacy.tax_regime ?? '8_percent'),
          String(legacy.vat_status ?? 'Non-VAT (8% Option)'),
          String(legacy.line_of_business ?? ''),
          String(legacy.psic_code ?? ''),
          String(legacy.registration_date ?? ''),
          String(legacy.street_address ?? ''),
          String(legacy.barangay ?? ''),
          String(legacy.city_municipality ?? ''),
          String(legacy.province ?? ''),
          String(legacy.zip_code ?? ''),
          String(legacy.email ?? ''),
          String(legacy.contact_number ?? ''),
          String(legacy.required_forms_json ?? '[]'),
          String(legacy.ebir_directory ?? ''),
          Number(legacy.auto_sync_enabled ?? 1),
          Number(legacy.match_tin_on_sync ?? 1),
          String(legacy.updated_at ?? new Date().toISOString())
        );
        setMeta('active_profile_id', '1', db);
      } else {
        const newId = createBlankProfileRow(db);
        setMeta('active_profile_id', String(newId), db);
      }
    } else {
      const newId = createBlankProfileRow(db);
      setMeta('active_profile_id', String(newId), db);
      setMeta('initialized_at', new Date().toISOString(), db);
    }
  }

  // Ensure active_profile_id points to an existing profile
  const activeRaw = getMeta('active_profile_id', db);
  const activeId = Number(activeRaw);
  const activeRow = Number.isFinite(activeId)
    ? db.prepare('SELECT id FROM profiles WHERE id = ?').get(activeId)
    : undefined;
  if (!activeRow) {
    const first = db.prepare('SELECT id FROM profiles ORDER BY id ASC LIMIT 1').get() as { id: number };
    setMeta('active_profile_id', String(first.id), db);
  }

  const existingSettings = getMeta('settings_json', db);
  if (!existingSettings) {
    const defaults: AppSettings = {
      accentTheme: 'emerald',
      compactTables: false,
      autoWatchIntervalSec: 30,
      fiscalYearFilter: 'all',
      currencySymbol: '₱',
      deadlineNotificationsEnabled: true,
    };
    setMeta('settings_json', JSON.stringify(defaults), db);
  }
}

export function getMeta(key: string, db = getDb()): string | null {
  const row = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setMeta(key: string, value: string, db = getDb()): void {
  db.prepare(`
    INSERT INTO app_meta (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

export function getActiveProfileId(db = getDb()): number {
  const raw = Number(getMeta('active_profile_id', db));
  if (Number.isFinite(raw)) {
    const row = db.prepare('SELECT id FROM profiles WHERE id = ?').get(raw) as { id: number } | undefined;
    if (row) return row.id;
  }
  const first = db.prepare('SELECT id FROM profiles ORDER BY id ASC LIMIT 1').get() as
    | { id: number }
    | undefined;
  if (first) {
    setMeta('active_profile_id', String(first.id), db);
    return first.id;
  }
  const created = createBlankProfileRow(db);
  setMeta('active_profile_id', String(created), db);
  return created;
}

export function setActiveProfileId(id: number): boolean {
  const db = getDb();
  const row = db.prepare('SELECT id FROM profiles WHERE id = ?').get(id) as { id: number } | undefined;
  if (!row) return false;
  setMeta('active_profile_id', String(row.id), db);
  return true;
}

export function getSettings(): AppSettings {
  const raw = getMeta('settings_json');
  const defaults: AppSettings = {
    accentTheme: 'emerald',
    compactTables: false,
    autoWatchIntervalSec: 30,
    fiscalYearFilter: 'all',
    currencySymbol: '₱',
    deadlineNotificationsEnabled: true,
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const allowedThemes: AccentTheme[] = ['emerald', 'steel', 'amber', 'slate'];
    return {
      accentTheme:
        parsed.accentTheme && allowedThemes.includes(parsed.accentTheme)
          ? parsed.accentTheme
          : 'emerald',
      compactTables: Boolean(parsed.compactTables),
      autoWatchIntervalSec: Number.isFinite(parsed.autoWatchIntervalSec)
        ? Math.max(10, Math.min(300, Number(parsed.autoWatchIntervalSec)))
        : 30,
      fiscalYearFilter:
        parsed.fiscalYearFilter === 'all' || typeof parsed.fiscalYearFilter === 'number'
          ? parsed.fiscalYearFilter
          : 'all',
      currencySymbol:
        typeof parsed.currencySymbol === 'string' && parsed.currencySymbol.trim()
          ? parsed.currencySymbol.trim().slice(0, 4)
          : '₱',
      deadlineNotificationsEnabled:
        parsed.deadlineNotificationsEnabled !== undefined
          ? Boolean(parsed.deadlineNotificationsEnabled)
          : true,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(next: Partial<AppSettings>): AppSettings {
  const current = getSettings();
  const merged: AppSettings = { ...current, ...next };
  setMeta('settings_json', JSON.stringify(merged));
  return getSettings();
}

function mapProfileRow(row: Record<string, unknown>): TaxpayerProfile {
  let requiredForms: string[] = [];
  try {
    const parsed = JSON.parse(String(row.required_forms_json || '[]'));
    if (Array.isArray(parsed)) {
      requiredForms = parsed.map((c) => normalizeFormCode(String(c))).filter(Boolean);
    }
  } catch {
    requiredForms = [];
  }

  return {
    id: Number(row.id),
    fullName: String(row.full_name ?? ''),
    tradeName: String(row.trade_name ?? ''),
    tin: String(row.tin ?? ''),
    branchCode: String(row.branch_code ?? '00000'),
    rdoCode: String(row.rdo_code ?? ''),
    rdoName: String(row.rdo_name ?? ''),
    classification: String(row.classification) as TaxpayerClassification,
    taxRegime: String(row.tax_regime) as TaxRegime,
    vatStatus: String(row.vat_status) as VatStatus,
    lineOfBusiness: String(row.line_of_business ?? ''),
    psicCode: String(row.psic_code ?? ''),
    registrationDate: String(row.registration_date ?? ''),
    streetAddress: String(row.street_address ?? ''),
    barangay: String(row.barangay ?? ''),
    cityMunicipality: String(row.city_municipality ?? ''),
    province: String(row.province ?? ''),
    zipCode: String(row.zip_code ?? ''),
    email: String(row.email ?? ''),
    contactNumber: String(row.contact_number ?? ''),
    requiredForms,
    ebirDirectory: String(row.ebir_directory ?? ''),
    autoSyncEnabled: Boolean(row.auto_sync_enabled),
    matchTinOnSync: Boolean(row.match_tin_on_sync),
    updatedAt: String(row.updated_at ?? ''),
  };
}

export function listProfiles(): ProfileSummary[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM profiles ORDER BY id ASC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: String(r.full_name ?? ''),
    tradeName: String(r.trade_name ?? ''),
    tin: String(r.tin ?? ''),
    branchCode: String(r.branch_code ?? '00000'),
    rdoCode: String(r.rdo_code ?? ''),
    rdoName: String(r.rdo_name ?? ''),
    updatedAt: String(r.updated_at ?? ''),
  }));
}

export function getProfile(profileId?: number): TaxpayerProfile {
  const db = getDb();
  const id = profileId ?? getActiveProfileId(db);
  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    const fallbackId = getActiveProfileId(db);
    const fallbackRow = db.prepare('SELECT * FROM profiles WHERE id = ?').get(fallbackId) as Record<
      string,
      unknown
    >;
    return mapProfileRow(fallbackRow);
  }
  return mapProfileRow(row);
}

export function createProfile(partial?: Partial<TaxpayerProfile>): TaxpayerProfile {
  const db = getDb();
  const id = createBlankProfileRow(db, partial);
  setMeta('active_profile_id', String(id), db);
  return getProfile(id);
}

function getOtherProfileTins(db: DatabaseSync, excludeProfileId: number): Set<string> {
  const rows = db
    .prepare('SELECT tin FROM profiles WHERE id != ?')
    .all(excludeProfileId) as { tin: string }[];
  const set = new Set<string>();
  for (const r of rows) {
    const tin9 = normalizeTin(String(r.tin ?? ''));
    if (tin9.length === 9) set.add(tin9);
  }
  return set;
}

export function getProfileDeletePreview(
  id: number,
  candidateDirectories: string[] = []
): ProfileDeletePreview | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;

  const profile = mapProfileRow(row);
  const totalProfiles = Number(
    (db.prepare('SELECT COUNT(*) as cnt FROM profiles').get() as { cnt: number }).cnt
  );

  const filedCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM filed_returns WHERE profile_id = ?')
    .get(id) as { cnt: number };
  const savingsCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM savings_entries WHERE profile_id = ?')
    .get(id) as { cnt: number };
  const targetsCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM savings_targets WHERE profile_id = ?')
    .get(id) as { cnt: number };
  const logsCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM scan_logs WHERE profile_id = ?')
    .get(id) as { cnt: number };

  const attachmentRows = db
    .prepare('SELECT id, filename, size_bytes, storage_name FROM return_attachments WHERE profile_id = ?')
    .all(id) as { id: string; filename: string; size_bytes: number; storage_name: string }[];

  const sourcePathRows = db
    .prepare('SELECT source_path FROM filed_returns WHERE profile_id = ?')
    .all(id) as { source_path: string }[];

  const protectedTins = getOtherProfileTins(db, id);
  const matched = findMatchingEbirFiles({
    tin: profile.tin,
    ebirDirectory: profile.ebirDirectory,
    candidateDirectories,
    recordedSourcePaths: sourcePathRows.map((r) => String(r.source_path ?? '')),
    protectedTins,
  });

  const tin9 = normalizeTin(profile.tin);
  const hasValidTin = tin9.length === 9;

  let note: string | undefined;
  if (!hasValidTin) {
    note =
      'No 9-digit TIN is saved for this profile. Only exact recorded return file paths (if present on disk) will be matched; eBIRForms folders will not be scanned by TIN.';
  } else if (!matched.ebirDirectoryExists) {
    note =
      'No eBIRForms directory was found on this machine, so no external eBIRForms profile or XML files can be removed here.';
  } else if (matched.files.length === 0) {
    note =
      'eBIRForms directory was scanned, and no profile entries or XML files matched this taxpayer TIN.';
  }

  return {
    profileId: profile.id,
    fullName: profile.fullName,
    tradeName: profile.tradeName,
    tin: profile.tin,
    branchCode: profile.branchCode,
    ebirDirectory: profile.ebirDirectory,
    ebirDirectoryExists: matched.ebirDirectoryExists,
    isLastProfile: totalProfiles <= 1,
    hasValidTin,
    dbCounts: {
      filedReturns: Number(filedCountRow.cnt),
      attachments: attachmentRows.length,
      savingsEntries: Number(savingsCountRow.cnt),
      savingsTargets: Number(targetsCountRow.cnt),
      scanLogs: Number(logsCountRow.cnt),
    },
    attachmentFiles: attachmentRows.map((a) => ({
      id: String(a.id),
      filename: String(a.filename),
      sizeBytes: Number(a.size_bytes),
      existsOnDisk: attachmentFileExists(String(a.storage_name)),
    })),
    ebirFiles: matched.files,
    skippedProtectedCount: matched.skippedProtectedCount,
    note,
  };
}

export function deleteProfile(
  id: number,
  options: { deleteEbirFiles?: boolean; candidateDirectories?: string[] } = {}
): ProfileDeleteResult | null {
  const db = getDb();
  const existingRow = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existingRow) return null;

  const profile = mapProfileRow(existingRow);

  // Discover real eBIRForms files BEFORE removing SQLite rows (while source_path records still exist)
  const sourcePathRows = db
    .prepare('SELECT source_path FROM filed_returns WHERE profile_id = ?')
    .all(id) as { source_path: string }[];
  const protectedTins = getOtherProfileTins(db, id);

  const matched = findMatchingEbirFiles({
    tin: profile.tin,
    ebirDirectory: profile.ebirDirectory,
    candidateDirectories: options.candidateDirectories ?? [],
    recordedSourcePaths: sourcePathRows.map((r) => String(r.source_path ?? '')),
    protectedTins,
  });

  // Delete attachment files on disk for this profile
  const attachments = db
    .prepare('SELECT storage_name FROM return_attachments WHERE profile_id = ?')
    .all(id) as { storage_name: string }[];
  let attachmentsDeleted = 0;
  const failedPaths: { path: string; error: string }[] = [];
  for (const att of attachments) {
    if (attachmentFileExists(att.storage_name)) {
      const ok = deleteAttachmentFile(att.storage_name);
      if (ok) attachmentsDeleted++;
      else failedPaths.push({ path: att.storage_name, error: 'Failed to delete attachment file.' });
    }
  }

  // Real SQLite deletions with exact counts
  const attDelRes = db.prepare('DELETE FROM return_attachments WHERE profile_id = ?').run(id);
  const retDelRes = db.prepare('DELETE FROM filed_returns WHERE profile_id = ?').run(id);
  const savDelRes = db.prepare('DELETE FROM savings_entries WHERE profile_id = ?').run(id);
  const tgtDelRes = db.prepare('DELETE FROM savings_targets WHERE profile_id = ?').run(id);
  const logDelRes = db.prepare('DELETE FROM scan_logs WHERE profile_id = ?').run(id);
  db.prepare('DELETE FROM profiles WHERE id = ?').run(id);

  // Real eBIRForms file / shared-profile entry deletions when requested
  let ebirFilesDeleted = 0;
  let ebirEntriesRemoved = 0;
  const deletedPaths: string[] = [];
  const updatedPaths: string[] = [];

  if (options.deleteEbirFiles && matched.files.length > 0) {
    const cleanup = executeEbirCleanup(matched.files, profile.tin);
    ebirFilesDeleted = cleanup.ebirFilesDeleted;
    ebirEntriesRemoved = cleanup.ebirEntriesRemoved;
    deletedPaths.push(...cleanup.deletedPaths);
    updatedPaths.push(...cleanup.updatedPaths);
    failedPaths.push(...cleanup.failedPaths);
  }

  // Ensure at least one clean blank profile always remains for the app shell
  let isResetToBlank = false;
  const remaining = db.prepare('SELECT id FROM profiles ORDER BY id ASC LIMIT 1').get() as
    | { id: number }
    | undefined;
  if (remaining) {
    setMeta('active_profile_id', String(remaining.id), db);
  } else {
    const newId = createBlankProfileRow(db);
    setMeta('active_profile_id', String(newId), db);
    isResetToBlank = true;
  }

  return {
    deletedProfileId: id,
    deletedProfileName: profile.fullName || 'Untitled Profile',
    dbDeleted: {
      filedReturns: Number(retDelRes.changes),
      attachments: Number(attDelRes.changes),
      savingsEntries: Number(savDelRes.changes),
      savingsTargets: Number(tgtDelRes.changes),
      scanLogs: Number(logDelRes.changes),
    },
    attachmentsDeleted,
    ebirFilesDeleted,
    ebirEntriesRemoved,
    deletedPaths,
    updatedPaths,
    failedPaths,
    ebirDirectoryExists: matched.ebirDirectoryExists,
    isResetToBlank,
  };
}

export function updateProfile(patch: Partial<TaxpayerProfile>, profileId?: number): TaxpayerProfile {
  const db = getDb();
  const targetId = profileId ?? getActiveProfileId(db);
  const current = getProfile(targetId);
  const now = new Date().toISOString();

  const merged: TaxpayerProfile = {
    ...current,
    ...patch,
    id: targetId,
    requiredForms: Array.isArray(patch.requiredForms)
      ? Array.from(new Set(patch.requiredForms.map((c) => normalizeFormCode(String(c))).filter(Boolean)))
      : current.requiredForms,
    tin: patch.tin !== undefined ? formatTin(String(patch.tin)) : current.tin,
    branchCode:
      patch.branchCode !== undefined
        ? String(patch.branchCode).replace(/\D/g, '').padStart(5, '0').slice(0, 5)
        : current.branchCode,
    updatedAt: now,
  };

  if (merged.tin === 'Not set') merged.tin = '';

  db.prepare(`
    UPDATE profiles SET
      full_name = ?, trade_name = ?, tin = ?, branch_code = ?, rdo_code = ?, rdo_name = ?,
      classification = ?, tax_regime = ?, vat_status = ?, line_of_business = ?, psic_code = ?,
      registration_date = ?, street_address = ?, barangay = ?, city_municipality = ?,
      province = ?, zip_code = ?, email = ?, contact_number = ?, required_forms_json = ?,
      ebir_directory = ?, auto_sync_enabled = ?, match_tin_on_sync = ?, updated_at = ?
    WHERE id = ?
  `).run(
    merged.classification.startsWith('Non-Individual')
      ? merged.fullName.trim()
      : normalizeEbirIndividualName(merged.fullName),
    merged.tradeName.trim(),
    merged.tin.trim(),
    merged.branchCode.trim(),
    merged.rdoCode.trim(),
    merged.rdoName.trim(),
    merged.classification,
    merged.taxRegime,
    merged.vatStatus,
    merged.lineOfBusiness.trim(),
    merged.psicCode.trim(),
    merged.registrationDate.trim(),
    merged.streetAddress.trim(),
    merged.barangay.trim(),
    merged.cityMunicipality.trim(),
    merged.province.trim(),
    merged.zipCode.trim(),
    merged.email.trim(),
    merged.contactNumber.trim(),
    JSON.stringify(merged.requiredForms),
    merged.ebirDirectory.trim(),
    merged.autoSyncEnabled ? 1 : 0,
    merged.matchTinOnSync ? 1 : 0,
    now,
    targetId
  );

  return getProfile(targetId);
}

export function listAttachmentsForProfile(profileId?: number): Map<string, ReturnAttachment[]> {
  const db = getDb();
  const id = profileId ?? getActiveProfileId(db);
  const rows = db
    .prepare(
      `SELECT id, return_id, filename, mime_type, size_bytes, uploaded_at
       FROM return_attachments WHERE profile_id = ? ORDER BY uploaded_at DESC`
    )
    .all(id) as Record<string, unknown>[];

  const map = new Map<string, ReturnAttachment[]>();
  for (const r of rows) {
    const returnId = String(r.return_id);
    const list = map.get(returnId) ?? [];
    list.push({
      id: String(r.id),
      returnId,
      filename: String(r.filename),
      mimeType: String(r.mime_type),
      sizeBytes: Number(r.size_bytes),
      uploadedAt: String(r.uploaded_at),
    });
    map.set(returnId, list);
  }
  return map;
}

export function addAttachmentRecord(input: {
  returnId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageName: string;
}): ReturnAttachment | null {
  const db = getDb();
  const ret = db
    .prepare('SELECT id, profile_id FROM filed_returns WHERE id = ?')
    .get(input.returnId) as { id: string; profile_id: number } | undefined;
  if (!ret) return null;

  const id = `att_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO return_attachments (id, return_id, profile_id, filename, mime_type, size_bytes, storage_name, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, ret.id, ret.profile_id, input.filename, input.mimeType, input.sizeBytes, input.storageName, now);

  return {
    id,
    returnId: ret.id,
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    uploadedAt: now,
  };
}

export function getAttachmentRecord(
  attachmentId: string
): { id: string; returnId: string; filename: string; mimeType: string; sizeBytes: number; storageName: string } | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM return_attachments WHERE id = ?')
    .get(attachmentId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    returnId: String(row.return_id),
    filename: String(row.filename),
    mimeType: String(row.mime_type),
    sizeBytes: Number(row.size_bytes),
    storageName: String(row.storage_name),
  };
}

export function deleteAttachmentRecord(attachmentId: string): boolean {
  const db = getDb();
  const existing = getAttachmentRecord(attachmentId);
  if (!existing) return false;
  deleteAttachmentFile(existing.storageName);
  const res = db.prepare('DELETE FROM return_attachments WHERE id = ?').run(attachmentId);
  return Number(res.changes) > 0;
}

export function listFiledReturns(profileId?: number): FiledReturn[] {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const attMap = listAttachmentsForProfile(targetProfileId);
  const rows = db
    .prepare(
      `SELECT * FROM filed_returns
       WHERE profile_id = ? AND filing_status = 'FILED'
       ORDER BY date_filed DESC, period_end_date DESC`
    )
    .all(targetProfileId) as Record<string, unknown>[];

  return rows.map((r) => {
    const id = String(r.id);
    return {
      id,
      sourceFile: String(r.source_file),
      sourcePath: String(r.source_path),
      sourceType: String(r.source_type) as FiledReturn['sourceType'],
      fileHash: String(r.file_hash),
      formCode: String(r.form_code),
      formVersion: String(r.form_version),
      tin: String(r.tin),
      branchCode: String(r.branch_code),
      taxpayerName: String(r.taxpayer_name),
      returnPeriod: String(r.return_period),
      periodEndDate: String(r.period_end_date),
      taxableYear: Number(r.taxable_year),
      dateFiled: String(r.date_filed),
      confirmationNumber: String(r.confirmation_number),
      grossSales: Number(r.gross_sales),
      taxableIncome: Number(r.taxable_income),
      taxDue: Number(r.tax_due),
      taxCredits: Number(r.tax_credits),
      penalties: Number(r.penalties),
      amountPayable: Number(r.amount_payable),
      amountPaid: Number(r.amount_paid),
      filingStatus: 'FILED',
      notes: String(r.notes),
      syncedAt: String(r.synced_at),
      attachments: attMap.get(id) ?? [],
    };
  });
}

export function upsertFiledReturn(
  record: Omit<FiledReturn, 'id' | 'syncedAt' | 'attachments'>,
  profileId?: number
): 'inserted' | 'updated' {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT id FROM filed_returns WHERE profile_id = ? AND file_hash = ?')
    .get(targetProfileId, record.fileHash) as { id: string } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE filed_returns SET
        source_file = ?, source_path = ?, form_code = ?, form_version = ?,
        tin = ?, branch_code = ?, taxpayer_name = ?, return_period = ?,
        period_end_date = ?, taxable_year = ?, date_filed = ?, confirmation_number = ?,
        gross_sales = ?, taxable_income = ?, tax_due = ?, tax_credits = ?,
        penalties = ?, amount_payable = ?, amount_paid = ?, notes = ?, synced_at = ?
      WHERE id = ? AND profile_id = ?
    `).run(
      record.sourceFile,
      record.sourcePath,
      normalizeFormCode(record.formCode),
      record.formVersion,
      record.tin,
      record.branchCode,
      record.taxpayerName,
      record.returnPeriod,
      record.periodEndDate,
      record.taxableYear,
      record.dateFiled,
      record.confirmationNumber,
      record.grossSales,
      record.taxableIncome,
      record.taxDue,
      record.taxCredits,
      record.penalties,
      record.amountPayable,
      record.amountPaid,
      record.notes,
      now,
      existing.id,
      targetProfileId
    );
    return 'updated';
  }

  const id = `ret_${crypto.randomUUID()}`;
  db.prepare(`
    INSERT INTO filed_returns (
      id, profile_id, source_file, source_path, source_type, file_hash, form_code, form_version,
      tin, branch_code, taxpayer_name, return_period, period_end_date, taxable_year,
      date_filed, confirmation_number, gross_sales, taxable_income, tax_due, tax_credits,
      penalties, amount_payable, amount_paid, filing_status, notes, synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'FILED', ?, ?)
  `).run(
    id,
    targetProfileId,
    record.sourceFile,
    record.sourcePath,
    record.sourceType,
    record.fileHash,
    normalizeFormCode(record.formCode),
    record.formVersion,
    record.tin,
    record.branchCode,
    record.taxpayerName,
    record.returnPeriod,
    record.periodEndDate,
    record.taxableYear,
    record.dateFiled,
    record.confirmationNumber,
    record.grossSales,
    record.taxableIncome,
    record.taxDue,
    record.taxCredits,
    record.penalties,
    record.amountPayable,
    record.amountPaid,
    record.notes,
    now
  );
  return 'inserted';
}

export function deleteFiledReturn(id: string): boolean {
  const db = getDb();
  const profileId = getActiveProfileId(db);
  const atts = db
    .prepare('SELECT storage_name FROM return_attachments WHERE return_id = ? AND profile_id = ?')
    .all(id, profileId) as { storage_name: string }[];
  for (const att of atts) {
    deleteAttachmentFile(att.storage_name);
  }
  db.prepare('DELETE FROM return_attachments WHERE return_id = ? AND profile_id = ?').run(id, profileId);
  const res = db
    .prepare('DELETE FROM filed_returns WHERE id = ? AND profile_id = ?')
    .run(id, profileId);
  return Number(res.changes) > 0;
}

export function listSavingsEntries(profileId?: number): SavingsEntry[] {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const rows = db
    .prepare(
      'SELECT * FROM savings_entries WHERE profile_id = ? ORDER BY entry_date DESC, created_at DESC'
    )
    .all(targetProfileId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    entryType: String(r.entry_type) as SavingsEntry['entryType'],
    formCode: String(r.form_code),
    taxablePeriod: String(r.taxable_period),
    amount: Number(r.amount),
    entryDate: String(r.entry_date),
    reference: String(r.reference),
    notes: String(r.notes),
    createdAt: String(r.created_at),
  }));
}

export function addSavingsEntry(
  input: Omit<SavingsEntry, 'id' | 'createdAt'>,
  profileId?: number
): SavingsEntry {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const id = `sav_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO savings_entries (
      id, profile_id, entry_type, form_code, taxable_period, amount, entry_date, reference, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    targetProfileId,
    input.entryType,
    normalizeFormCode(input.formCode),
    input.taxablePeriod.trim(),
    Math.max(0, Number(input.amount) || 0),
    input.entryDate.trim(),
    input.reference.trim(),
    input.notes.trim(),
    now
  );
  return {
    ...input,
    id,
    formCode: normalizeFormCode(input.formCode),
    createdAt: now,
  };
}

export function updateSavingsEntry(
  id: string,
  patch: Partial<Omit<SavingsEntry, 'id' | 'createdAt'>>
): SavingsEntry | null {
  const db = getDb();
  const profileId = getActiveProfileId(db);
  const existing = db
    .prepare('SELECT * FROM savings_entries WHERE id = ? AND profile_id = ?')
    .get(id, profileId) as Record<string, unknown> | undefined;
  if (!existing) return null;

  const next = {
    entryType: (patch.entryType ?? String(existing.entry_type)) as SavingsEntry['entryType'],
    formCode: normalizeFormCode(patch.formCode ?? String(existing.form_code)),
    taxablePeriod: (patch.taxablePeriod ?? String(existing.taxable_period)).trim(),
    amount:
      patch.amount !== undefined ? Math.max(0, Number(patch.amount) || 0) : Number(existing.amount),
    entryDate: (patch.entryDate ?? String(existing.entry_date)).trim(),
    reference: (patch.reference ?? String(existing.reference)).trim(),
    notes: (patch.notes ?? String(existing.notes)).trim(),
  };

  db.prepare(`
    UPDATE savings_entries
    SET entry_type = ?, form_code = ?, taxable_period = ?, amount = ?, entry_date = ?, reference = ?, notes = ?
    WHERE id = ? AND profile_id = ?
  `).run(
    next.entryType,
    next.formCode,
    next.taxablePeriod,
    next.amount,
    next.entryDate,
    next.reference,
    next.notes,
    id,
    profileId
  );

  return {
    id,
    ...next,
    createdAt: String(existing.created_at),
  };
}

export function deleteSavingsEntry(id: string): boolean {
  const db = getDb();
  const profileId = getActiveProfileId(db);
  const res = db
    .prepare('DELETE FROM savings_entries WHERE id = ? AND profile_id = ?')
    .run(id, profileId);
  return Number(res.changes) > 0;
}

export function listSavingsTargets(profileId?: number): SavingsTarget[] {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const rows = db
    .prepare('SELECT * FROM savings_targets WHERE profile_id = ? ORDER BY due_date ASC')
    .all(targetProfileId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    formCode: String(r.form_code),
    taxablePeriod: String(r.taxable_period),
    dueDate: String(r.due_date),
    targetAmount: Number(r.target_amount),
    notes: String(r.notes),
    updatedAt: String(r.updated_at),
  }));
}

export function upsertSavingsTarget(
  input: {
    id?: string;
    formCode: string;
    taxablePeriod: string;
    dueDate: string;
    targetAmount: number;
    notes?: string;
  },
  profileId?: number
): SavingsTarget {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const now = new Date().toISOString();
  const id = input.id || `tgt_${crypto.randomUUID()}`;
  const normalizedCode = normalizeFormCode(input.formCode);
  const amount = Math.max(0, Number(input.targetAmount) || 0);

  db.prepare(`
    INSERT INTO savings_targets (id, profile_id, form_code, taxable_period, due_date, target_amount, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      form_code = excluded.form_code,
      taxable_period = excluded.taxable_period,
      due_date = excluded.due_date,
      target_amount = excluded.target_amount,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).run(
    id,
    targetProfileId,
    normalizedCode,
    input.taxablePeriod.trim(),
    input.dueDate.trim(),
    amount,
    (input.notes ?? '').trim(),
    now
  );

  return {
    id,
    formCode: normalizedCode,
    taxablePeriod: input.taxablePeriod.trim(),
    dueDate: input.dueDate.trim(),
    targetAmount: amount,
    notes: (input.notes ?? '').trim(),
    updatedAt: now,
  };
}

export function deleteSavingsTarget(id: string): boolean {
  const db = getDb();
  const profileId = getActiveProfileId(db);
  const res = db
    .prepare('DELETE FROM savings_targets WHERE id = ? AND profile_id = ?')
    .run(id, profileId);
  return Number(res.changes) > 0;
}

export function addScanLog(entry: Omit<ScanLogEntry, 'id' | 'scannedAt'>): ScanLogEntry {
  const db = getDb();
  const profileId = getActiveProfileId(db);
  const now = new Date().toISOString();
  const result = db
    .prepare(`
      INSERT INTO scan_logs (
        profile_id, scanned_at, directory, trigger_type, total_files_found,
        filed_imported, filed_updated, drafts_excluded,
        non_matching_tin_excluded, invalid_skipped, status, message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      profileId,
      now,
      entry.directory,
      entry.trigger,
      entry.totalFilesFound,
      entry.filedImported,
      entry.filedUpdated,
      entry.draftsExcluded,
      entry.nonMatchingTinExcluded,
      entry.invalidSkipped,
      entry.status,
      entry.message
    );

  // Keep scan logs lean per profile
  db.prepare(`
    DELETE FROM scan_logs
    WHERE profile_id = ? AND id NOT IN (
      SELECT id FROM scan_logs WHERE profile_id = ? ORDER BY id DESC LIMIT 100
    )
  `).run(profileId, profileId);

  return {
    ...entry,
    id: Number(result.lastInsertRowid),
    scannedAt: now,
  };
}

export function listScanLogs(limit = 20, profileId?: number): ScanLogEntry[] {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const safeLimit = Math.max(1, Math.min(100, limit));
  const rows = db
    .prepare('SELECT * FROM scan_logs WHERE profile_id = ? ORDER BY id DESC LIMIT ?')
    .all(targetProfileId, safeLimit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: Number(r.id),
    scannedAt: String(r.scanned_at),
    directory: String(r.directory),
    trigger: String(r.trigger_type) as ScanLogEntry['trigger'],
    totalFilesFound: Number(r.total_files_found),
    filedImported: Number(r.filed_imported),
    filedUpdated: Number(r.filed_updated),
    draftsExcluded: Number(r.drafts_excluded),
    nonMatchingTinExcluded: Number(r.non_matching_tin_excluded),
    invalidSkipped: Number(r.invalid_skipped),
    status: String(r.status) as ScanLogEntry['status'],
    message: String(r.message),
  }));
}

export function getObligationsForCurrentState(profileId?: number): FilingObligation[] {
  const profile = getProfile(profileId);
  const returns = listFiledReturns(profile.id);
  return computeUpcomingObligations(profile.requiredForms, returns);
}

export function listProfileComplianceOverviews(
  referenceDate: Date = new Date()
): ProfileComplianceOverview[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM profiles ORDER BY id ASC').all() as Record<
    string,
    unknown
  >[];
  const currentYear = referenceDate.getFullYear();

  return rows.map((row) => {
    const profile = mapProfileRow(row);
    const returns = listFiledReturns(profile.id);
    const totalTaxPaid = returns.reduce((sum, r) => sum + (Number(r.amountPaid) || 0), 0);

    const annualDeadlines = computeAnnualComplianceCalendar(
      profile.requiredForms,
      returns,
      currentYear,
      referenceDate
    );

    const unfiledActionable: ProfileUnfiledForm[] = annualDeadlines
      .filter((d) => d.status === 'overdue' || d.status === 'due-soon')
      .map((d) => ({
        id: d.id,
        formCode: d.formCode,
        title: d.title,
        frequency: d.frequency,
        periodLabel: d.periodLabel,
        dueDate: d.dueDate,
        daysUntilDue: d.daysUntilDue,
        status: d.status === 'overdue' ? 'overdue' : 'due-soon',
      }));

    // Also include the next upcoming unfiled obligation per form for visibility when nothing is overdue/due-soon
    const upcoming = computeUpcomingObligations(profile.requiredForms, returns, referenceDate);
    const seenKeys = new Set(unfiledActionable.map((u) => `${u.formCode}|${u.periodLabel}`));
    const upcomingExtra: ProfileUnfiledForm[] = upcoming
      .filter(
        (o) =>
          o.status === 'upcoming' &&
          Boolean(o.dueDate) &&
          !seenKeys.has(`${o.formCode}|${o.periodLabel}`)
      )
      .map((o) => ({
        id: `${o.formCode}-${o.dueDate}`,
        formCode: o.formCode,
        title: o.title,
        frequency: o.frequency,
        periodLabel: o.periodLabel,
        dueDate: o.dueDate,
        daysUntilDue: o.daysUntilDue,
        status: 'upcoming' as const,
      }));

    const overdueCount = unfiledActionable.filter((u) => u.status === 'overdue').length;
    const dueSoonCount = unfiledActionable.filter((u) => u.status === 'due-soon').length;

    const statusRank: Record<ProfileUnfiledForm['status'], number> = {
      overdue: 0,
      'due-soon': 1,
      upcoming: 2,
    };

    const unfiledForms = [...unfiledActionable, ...upcomingExtra].sort(
      (a, b) => statusRank[a.status] - statusRank[b.status] || a.dueDate.localeCompare(b.dueDate)
    );

    let complianceStatus: ProfileComplianceOverview['complianceStatus'] = 'up-to-date';
    if (profile.requiredForms.length === 0) {
      complianceStatus = 'no-forms';
    } else if (overdueCount > 0) {
      complianceStatus = 'overdue';
    } else if (dueSoonCount > 0) {
      complianceStatus = 'due-soon';
    }

    const nextDueDate = unfiledForms.length > 0 ? unfiledForms[0].dueDate : null;

    return {
      id: profile.id,
      fullName: profile.fullName,
      tradeName: profile.tradeName,
      tin: profile.tin,
      branchCode: profile.branchCode,
      rdoCode: profile.rdoCode,
      rdoName: profile.rdoName,
      classification: profile.classification,
      taxRegime: profile.taxRegime,
      requiredFormsCount: profile.requiredForms.length,
      filedReturnsCount: returns.length,
      totalTaxPaid,
      overdueCount,
      dueSoonCount,
      unfiledForms,
      nextDueDate,
      complianceStatus,
      updatedAt: profile.updatedAt,
    };
  });
}

export function clearTransactionalData(profileId?: number): void {
  const db = getDb();
  const id = profileId ?? getActiveProfileId(db);
  const atts = db
    .prepare('SELECT storage_name FROM return_attachments WHERE profile_id = ?')
    .all(id) as { storage_name: string }[];
  for (const att of atts) {
    deleteAttachmentFile(att.storage_name);
  }
  db.prepare('DELETE FROM return_attachments WHERE profile_id = ?').run(id);
  db.prepare('DELETE FROM filed_returns WHERE profile_id = ?').run(id);
  db.prepare('DELETE FROM savings_entries WHERE profile_id = ?').run(id);
  db.prepare('DELETE FROM savings_targets WHERE profile_id = ?').run(id);
  db.prepare('DELETE FROM scan_logs WHERE profile_id = ?').run(id);
}

export function resetProfileAndData(): void {
  const db = getDb();
  const id = getActiveProfileId(db);
  const now = new Date().toISOString();
  clearTransactionalData(id);
  db.prepare(`
    UPDATE profiles SET
      full_name = '', trade_name = '', tin = '', branch_code = '00000',
      rdo_code = '', rdo_name = '', line_of_business = '', psic_code = '',
      registration_date = '', street_address = '', barangay = '',
      city_municipality = '', province = '', zip_code = '', email = '',
      contact_number = '', required_forms_json = '[]', updated_at = ?
    WHERE id = ?
  `).run(now, id);
}

export function exportFullBackup() {
  const db = getDb();
  const profileRows = db.prepare('SELECT * FROM profiles ORDER BY id ASC').all() as Record<
    string,
    unknown
  >[];
  const returnRows = db
    .prepare("SELECT * FROM filed_returns WHERE filing_status = 'FILED' ORDER BY date_filed DESC")
    .all() as Record<string, unknown>[];
  const entryRows = db.prepare('SELECT * FROM savings_entries ORDER BY entry_date DESC').all() as Record<
    string,
    unknown
  >[];
  const targetRows = db.prepare('SELECT * FROM savings_targets ORDER BY due_date ASC').all() as Record<
    string,
    unknown
  >[];

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    application: 'RJSP BIR',
    author: 'Rodney Jan S. Parian',
    activeProfileId: getActiveProfileId(db),
    settings: getSettings(),
    profiles: profileRows.map(mapProfileRow),
    filedReturns: returnRows.map((r) => ({
      id: String(r.id),
      profileId: Number(r.profile_id),
      sourceFile: String(r.source_file),
      sourcePath: String(r.source_path),
      sourceType: String(r.source_type) as FiledReturn['sourceType'],
      fileHash: String(r.file_hash),
      formCode: String(r.form_code),
      formVersion: String(r.form_version),
      tin: String(r.tin),
      branchCode: String(r.branch_code),
      taxpayerName: String(r.taxpayer_name),
      returnPeriod: String(r.return_period),
      periodEndDate: String(r.period_end_date),
      taxableYear: Number(r.taxable_year),
      dateFiled: String(r.date_filed),
      confirmationNumber: String(r.confirmation_number),
      grossSales: Number(r.gross_sales),
      taxableIncome: Number(r.taxable_income),
      taxDue: Number(r.tax_due),
      taxCredits: Number(r.tax_credits),
      penalties: Number(r.penalties),
      amountPayable: Number(r.amount_payable),
      amountPaid: Number(r.amount_paid),
      filingStatus: 'FILED' as const,
      notes: String(r.notes),
      syncedAt: String(r.synced_at),
    })),
    savingsEntries: entryRows.map((r) => ({
      id: String(r.id),
      profileId: Number(r.profile_id),
      entryType: String(r.entry_type) as SavingsEntry['entryType'],
      formCode: String(r.form_code),
      taxablePeriod: String(r.taxable_period),
      amount: Number(r.amount),
      entryDate: String(r.entry_date),
      reference: String(r.reference),
      notes: String(r.notes),
      createdAt: String(r.created_at),
    })),
    savingsTargets: targetRows.map((r) => ({
      id: String(r.id),
      profileId: Number(r.profile_id),
      formCode: String(r.form_code),
      taxablePeriod: String(r.taxable_period),
      dueDate: String(r.due_date),
      targetAmount: Number(r.target_amount),
      notes: String(r.notes),
      updatedAt: String(r.updated_at),
    })),
  };
}

export function importFullBackup(payload: unknown): {
  profilesRestored: number;
  returnsRestored: number;
  savingsRestored: number;
  targetsRestored: number;
} {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Backup file must be a valid JSON object.');
  }
  const obj = payload as Record<string, unknown>;
  const rawProfiles: unknown[] = Array.isArray(obj.profiles)
    ? obj.profiles
    : obj.profile && typeof obj.profile === 'object'
      ? [obj.profile]
      : [];

  if (rawProfiles.length === 0) {
    throw new Error('Backup file contains no taxpayer profiles.');
  }

  const db = getDb();
  const now = new Date().toISOString();
  const oldToNewProfileId = new Map<number, number>();
  let returnsRestored = 0;
  let savingsRestored = 0;
  let targetsRestored = 0;

  db.exec('BEGIN TRANSACTION;');
  try {
    // Clean existing records (keep attachment files untouched unless overwritten)
    const oldAtts = db.prepare('SELECT storage_name FROM return_attachments').all() as {
      storage_name: string;
    }[];
    db.exec(`
      DELETE FROM return_attachments;
      DELETE FROM filed_returns;
      DELETE FROM savings_entries;
      DELETE FROM savings_targets;
      DELETE FROM scan_logs;
      DELETE FROM profiles;
    `);

    for (const rawP of rawProfiles) {
      if (!rawP || typeof rawP !== 'object') continue;
      const p = rawP as Record<string, unknown>;
      const oldId = Number(p.id) || 1;
      const newId = createBlankProfileRow(db, {
        fullName: String(p.fullName ?? ''),
        tradeName: String(p.tradeName ?? ''),
        tin: String(p.tin ?? ''),
        branchCode: String(p.branchCode ?? '00000'),
        rdoCode: String(p.rdoCode ?? ''),
        rdoName: String(p.rdoName ?? ''),
        classification: (p.classification as TaxpayerClassification) ?? 'Individual - Self-Employed / Professional',
        taxRegime: (p.taxRegime as TaxRegime) ?? '8_percent',
        vatStatus: (p.vatStatus as VatStatus) ?? 'Non-VAT (8% Option)',
        lineOfBusiness: String(p.lineOfBusiness ?? ''),
        psicCode: String(p.psicCode ?? ''),
        registrationDate: String(p.registrationDate ?? ''),
        streetAddress: String(p.streetAddress ?? ''),
        barangay: String(p.barangay ?? ''),
        cityMunicipality: String(p.cityMunicipality ?? ''),
        province: String(p.province ?? ''),
        zipCode: String(p.zipCode ?? ''),
        email: String(p.email ?? ''),
        contactNumber: String(p.contactNumber ?? ''),
        requiredForms: Array.isArray(p.requiredForms) ? p.requiredForms.map(String) : [],
        ebirDirectory: String(p.ebirDirectory ?? ''),
        autoSyncEnabled: p.autoSyncEnabled !== false,
        matchTinOnSync: p.matchTinOnSync !== false,
      });
      oldToNewProfileId.set(oldId, newId);
    }

    if (oldToNewProfileId.size === 0) {
      throw new Error('No valid taxpayer profiles found in backup.');
    }

    const defaultProfileId = Array.from(oldToNewProfileId.values())[0];
    const resolvePid = (raw: unknown) => oldToNewProfileId.get(Number(raw)) ?? defaultProfileId;

    const rawReturns = Array.isArray(obj.filedReturns) ? obj.filedReturns : [];
    for (const rawR of rawReturns) {
      if (!rawR || typeof rawR !== 'object') continue;
      const r = rawR as Record<string, unknown>;
      // Strictly restore only confirmed filed returns
      if (r.filingStatus && String(r.filingStatus).toUpperCase() !== 'FILED') continue;
      const formCode = normalizeFormCode(String(r.formCode || ''));
      const returnPeriod = String(r.returnPeriod || '').trim();
      const dateFiled = String(r.dateFiled || '').trim();
      const confirmationNumber = String(r.confirmationNumber || '').trim();
      if (!formCode || !returnPeriod || !dateFiled || !confirmationNumber) continue;

      const pid = resolvePid(r.profileId);
      const fileHash =
        typeof r.fileHash === 'string' && r.fileHash
          ? r.fileHash
          : crypto
              .createHash('sha256')
              .update(`restore:${formCode}:${returnPeriod}:${confirmationNumber}:${dateFiled}`)
              .digest('hex');

      upsertFiledReturn(
        {
          sourceFile: String(r.sourceFile || 'Restored Backup'),
          sourcePath: String(r.sourcePath || 'backup://restore'),
          sourceType: r.sourceType === 'ebirforms_xml' ? 'ebirforms_xml' : 'manual_entry',
          fileHash,
          formCode,
          formVersion: String(r.formVersion || 'Restored'),
          tin: String(r.tin || ''),
          branchCode: String(r.branchCode || '00000'),
          taxpayerName: String(r.taxpayerName || ''),
          returnPeriod,
          periodEndDate: String(r.periodEndDate || dateFiled),
          taxableYear: Number(r.taxableYear) || new Date().getFullYear(),
          dateFiled,
          confirmationNumber,
          grossSales: Math.max(0, Number(r.grossSales) || 0),
          taxableIncome: Math.max(0, Number(r.taxableIncome) || 0),
          taxDue: Math.max(0, Number(r.taxDue) || 0),
          taxCredits: Math.max(0, Number(r.taxCredits) || 0),
          penalties: Math.max(0, Number(r.penalties) || 0),
          amountPayable: Math.max(0, Number(r.amountPayable) || 0),
          amountPaid: Math.max(0, Number(r.amountPaid) || 0),
          filingStatus: 'FILED',
          notes: String(r.notes || ''),
        },
        pid
      );
      returnsRestored++;
    }

    const allowedEntryTypes = new Set(['deposit', 'withdrawal', 'tax_payment']);
    const rawEntries = Array.isArray(obj.savingsEntries) ? obj.savingsEntries : [];
    for (const rawE of rawEntries) {
      if (!rawE || typeof rawE !== 'object') continue;
      const e = rawE as Record<string, unknown>;
      const entryType = String(e.entryType || '');
      const amount = Number(e.amount);
      if (!allowedEntryTypes.has(entryType) || !Number.isFinite(amount) || amount < 0) continue;
      addSavingsEntry(
        {
          entryType: entryType as SavingsEntry['entryType'],
          formCode: String(e.formCode || '1701Q'),
          taxablePeriod: String(e.taxablePeriod || 'General'),
          amount,
          entryDate: String(e.entryDate || now.slice(0, 10)),
          reference: String(e.reference || ''),
          notes: String(e.notes || ''),
        },
        resolvePid(e.profileId)
      );
      savingsRestored++;
    }

    const rawTargets = Array.isArray(obj.savingsTargets) ? obj.savingsTargets : [];
    for (const rawT of rawTargets) {
      if (!rawT || typeof rawT !== 'object') continue;
      const t = rawT as Record<string, unknown>;
      const amount = Number(t.targetAmount);
      if (!Number.isFinite(amount) || amount < 0) continue;
      upsertSavingsTarget(
        {
          formCode: String(t.formCode || '1701Q'),
          taxablePeriod: String(t.taxablePeriod || 'General'),
          dueDate: String(t.dueDate || ''),
          targetAmount: amount,
          notes: String(t.notes || ''),
        },
        resolvePid(t.profileId)
      );
      targetsRestored++;
    }

    if (obj.settings && typeof obj.settings === 'object') {
      saveSettings(obj.settings as Partial<AppSettings>);
    }

    const targetActive = resolvePid(obj.activeProfileId);
    setMeta('active_profile_id', String(targetActive), db);

    db.exec('COMMIT;');
    for (const att of oldAtts) {
      deleteAttachmentFile(att.storage_name);
    }
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    profilesRestored: oldToNewProfileId.size,
    returnsRestored,
    savingsRestored,
    targetsRestored,
  };
}
