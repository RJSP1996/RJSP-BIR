/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvEscape } from './shared/ebirParser.ts';
import { normalizeFormCode, normalizeTin } from './shared/birForms.ts';
import {
  addAttachmentRecord,
  addSavingsEntry,
  createProfile,
  DB_PATH,
  deleteAttachmentRecord,
  deleteFiledReturn,
  deleteProfile,
  deleteSavingsEntry,
  deleteSavingsTarget,
  exportFullBackup,
  getActiveProfileId,
  getAttachmentRecord,
  getMeta,
  getObligationsForCurrentState,
  getProfile,
  getProfileDeletePreview,
  getSettings,
  importFullBackup,
  listFiledReturns,
  listProfileComplianceOverviews,
  listProfiles,
  listSavingsEntries,
  listSavingsTargets,
  listScanLogs,
  resetProfileAndData,
  saveSettings,
  setActiveProfileId,
  setMeta,
  updateProfile,
  updateSavingsEntry,
  upsertFiledReturn,
  upsertSavingsTarget,
} from './server/db.ts';
import {
  deleteAttachmentFile,
  readAttachmentBuffer,
  saveAttachmentBuffer,
  validateAttachmentUpload,
} from './server/attachments.ts';
import {
  detectEbirDirectories,
  getCandidateEbirDirectories,
  hashContent,
  ingestUploadedXmlFiles,
  refreshDirectoryWatcher,
  scanDirectoryAndSync,
} from './server/scanner.ts';
import {
  BUILD_KIT_FILENAME,
  buildOrGetBuildKitArchive,
} from './server/buildKit.ts';
import {
  scanAndAdaptEbirProfiles,
  writeProfileInAdaptedFormat,
} from './server/ebirProfileFormat.ts';
import type { BootstrapPayload, SyncResponse } from './shared/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';
const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));

function resolveAppRootDir(): string {
  // When running bundled from dist-server/server.mjs, project root is parent directory
  const candidates = [
    path.resolve(SERVER_DIR),
    path.resolve(SERVER_DIR, '..'),
    path.resolve(process.cwd()),
  ];
  return (
    candidates.find((dir) => fs.existsSync(path.join(dir, 'dist', 'index.html'))) ||
    path.resolve(process.cwd())
  );
}

function buildBootstrapPayload(): BootstrapPayload {
  return {
    profile: getProfile(),
    profiles: listProfiles(),
    profileOverviews: listProfileComplianceOverviews(),
    activeProfileId: getActiveProfileId(),
    filedReturns: listFiledReturns(),
    savingsEntries: listSavingsEntries(),
    savingsTargets: listSavingsTargets(),
    scanLogs: listScanLogs(20),
    detectedDirectories: detectEbirDirectories(),
    settings: getSettings(),
    dbPath: DB_PATH,
    platform: process.platform,
    obligations: getObligationsForCurrentState(),
  };
}

function buildSyncResponse(scanLog: ReturnType<typeof scanDirectoryAndSync>): SyncResponse {
  return {
    scanLog,
    filedReturns: listFiledReturns(),
    obligations: getObligationsForCurrentState(),
    detectedDirectories: detectEbirDirectories(),
  };
}

async function startServer(): Promise<void> {
  // Initialize SQLite database immediately without blocking HTTP startup on disk scans
  const profile = getProfile();
  console.log(`[server] Local database ready: ${DB_PATH}`);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, dbPath: path.basename(DB_PATH) });
  });

  // Full application state from local SQLite database
  app.get('/api/bootstrap', (_req, res) => {
    try {
      res.json(buildBootstrapPayload());
    } catch {
      res.status(500).json({ error: 'Failed to read local database.' });
    }
  });

  // Update Taxpayer Profile -> auto-sync eBIRForms directory if enabled
  app.put('/api/profile', (req, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid profile payload.' });
        return;
      }
      if (typeof body.fullName === 'string' && !body.fullName.trim()) {
        res.status(400).json({ error: 'Registered full name is required.' });
        return;
      }

      const updated = updateProfile(body);
      refreshDirectoryWatcher();

      let scanLog = null;
      if (updated.autoSyncEnabled && updated.ebirDirectory) {
        scanLog = scanDirectoryAndSync(updated.ebirDirectory, 'profile_update');
      }

      res.json({
        profile: updated,
        profiles: listProfiles(),
        activeProfileId: getActiveProfileId(),
        scanLog,
        filedReturns: listFiledReturns(),
        obligations: getObligationsForCurrentState(),
        detectedDirectories: detectEbirDirectories(),
        scanLogs: listScanLogs(20),
      });
    } catch {
      res.status(500).json({ error: 'Failed to update taxpayer profile.' });
    }
  });

  // Multi-profile management routes
  app.get('/api/profiles', (_req, res) => {
    try {
      res.json({
        profiles: listProfiles(),
        activeProfileId: getActiveProfileId(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to list taxpayer profiles.' });
    }
  });

  app.get('/api/profiles/overview', (_req, res) => {
    try {
      res.json({
        profileOverviews: listProfileComplianceOverviews(),
        activeProfileId: getActiveProfileId(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to compute taxpayer compliance overview.' });
    }
  });

  app.post('/api/profiles', (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      createProfile(body);
      refreshDirectoryWatcher();
      res.status(201).json(buildBootstrapPayload());
    } catch {
      res.status(500).json({ error: 'Failed to create taxpayer profile.' });
    }
  });

  app.post('/api/profiles/:id/activate', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid profile ID.' });
        return;
      }
      const ok = setActiveProfileId(id);
      if (!ok) {
        res.status(404).json({ error: 'Taxpayer profile not found.' });
        return;
      }
      refreshDirectoryWatcher();
      res.json(buildBootstrapPayload());
    } catch {
      res.status(500).json({ error: 'Failed to switch taxpayer profile.' });
    }
  });

  app.get('/api/profiles/:id/delete-preview', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid profile ID.' });
        return;
      }
      const candidates = getCandidateEbirDirectories().map((c) => c.path);
      const preview = getProfileDeletePreview(id, candidates);
      if (!preview) {
        res.status(404).json({ error: 'Taxpayer profile not found.' });
        return;
      }
      res.json(preview);
    } catch {
      res.status(500).json({ error: 'Failed to scan related files for deletion.' });
    }
  });

  app.delete('/api/profiles/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid profile ID.' });
        return;
      }
      const deleteEbirFiles =
        req.body?.deleteEbirFiles === true || req.query.deleteEbirFiles === 'true';
      const candidates = getCandidateEbirDirectories().map((c) => c.path);
      const deleteResult = deleteProfile(id, {
        deleteEbirFiles,
        candidateDirectories: candidates,
      });
      if (!deleteResult) {
        res.status(404).json({ error: 'Taxpayer profile not found.' });
        return;
      }
      refreshDirectoryWatcher();
      res.json({
        deleteResult,
        bootstrap: buildBootstrapPayload(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to delete taxpayer profile.' });
    }
  });

  // Auto-scan and adapt to real eBIRForms profile file format on disk
  app.get('/api/ebir/profile-format', (req, res) => {
    try {
      const profile = getProfile();
      const dirParam = typeof req.query.directory === 'string' ? req.query.directory.trim() : '';
      const candidates = [
        dirParam,
        profile.ebirDirectory,
        ...getCandidateEbirDirectories().map((c) => c.path),
      ].filter(Boolean);
      const scanned = scanAndAdaptEbirProfiles(candidates);
      res.json(scanned);
    } catch {
      res.status(500).json({ error: 'Failed to scan eBIRForms profile file format.' });
    }
  });

  app.post('/api/ebir/profile-format/import', (req, res) => {
    try {
      const active = getProfile();
      const dirParam = typeof req.body?.directory === 'string' ? req.body.directory.trim() : '';
      const candidates = [
        dirParam,
        active.ebirDirectory,
        ...getCandidateEbirDirectories().map((c) => c.path),
      ].filter(Boolean);
      const scanned = scanAndAdaptEbirProfiles(candidates);
      if (!scanned.format.detected || scanned.profiles.length === 0) {
        res.status(404).json({
          error: scanned.format.notes || 'No readable eBIRForms profile records found on disk.',
          format: scanned.format,
        });
        return;
      }

      const existing = listProfiles();
      let imported = 0;
      let updated = 0;
      for (const rec of scanned.profiles) {
        const recTin9 = normalizeTin(rec.tin);
        const match = existing.find(
          (p) => recTin9.length === 9 && normalizeTin(p.tin) === recTin9
        );
        const patch = {
          fullName: rec.fullName || undefined,
          tradeName: rec.tradeName || undefined,
          tin: rec.tin || undefined,
          branchCode: rec.branchCode || undefined,
          rdoCode: rec.rdoCode || undefined,
          lineOfBusiness: rec.lineOfBusiness || undefined,
          psicCode: rec.psicCode || undefined,
          streetAddress: rec.streetAddress || undefined,
          barangay: rec.barangay || undefined,
          cityMunicipality: rec.cityMunicipality || undefined,
          province: rec.province || undefined,
          zipCode: rec.zipCode || undefined,
          email: rec.email || undefined,
          contactNumber: rec.contactNumber || undefined,
          ebirDirectory: dirParam || active.ebirDirectory || scanned.format.scannedDirectory,
        };
        if (match) {
          updateProfile(patch, match.id);
          updated++;
        } else {
          createProfile(patch);
          imported++;
        }
      }

      refreshDirectoryWatcher();
      res.json({
        imported,
        updated,
        format: scanned.format,
        bootstrap: buildBootstrapPayload(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to import eBIRForms profiles from disk.' });
    }
  });

  app.post('/api/ebir/profile-format/write', (req, res) => {
    try {
      const profile = getProfile();
      const dirParam = typeof req.body?.directory === 'string' ? req.body.directory.trim() : '';
      const candidates = [
        dirParam,
        profile.ebirDirectory,
        ...getCandidateEbirDirectories().map((c) => c.path),
      ].filter(Boolean);
      const scanned = scanAndAdaptEbirProfiles(candidates);
      if (!scanned.format.detected) {
        res.status(404).json({
          error: scanned.format.notes || 'No existing eBIRForms profile format found on disk.',
          format: scanned.format,
        });
        return;
      }

      const result = writeProfileInAdaptedFormat(profile, scanned.format);
      if (!result.ok) {
        res.status(400).json({ error: result.error, format: scanned.format });
        return;
      }
      res.json({ ...result, format: scanned.format });
    } catch {
      res.status(500).json({ error: 'Failed to write profile in adapted eBIRForms format.' });
    }
  });

  // Trigger eBIRForms scan & sync
  app.post('/api/sync', (req, res) => {
    try {
      const dirOverride =
        typeof req.body?.directory === 'string' ? req.body.directory.trim() : undefined;
      if (dirOverride) {
        updateProfile({ ebirDirectory: dirOverride });
        refreshDirectoryWatcher();
      }
      const scanLog = scanDirectoryAndSync(dirOverride, 'manual');
      res.json({
        ...buildSyncResponse(scanLog),
        profile: getProfile(),
        scanLogs: listScanLogs(20),
      });
    } catch {
      res.status(500).json({ error: 'Failed to scan eBIRForms directory.' });
    }
  });

  // Upload actual eBIRForms XML files directly (strictly excludes unfiled drafts)
  app.post('/api/returns/upload', (req, res) => {
    try {
      const files = req.body?.files;
      if (!Array.isArray(files) || files.length === 0) {
        res.status(400).json({ error: 'No XML files provided.' });
        return;
      }
      const sanitized = files
        .filter((f) => f && typeof f.filename === 'string' && typeof f.content === 'string')
        .map((f) => ({ filename: f.filename, content: f.content }));

      if (sanitized.length === 0) {
        res.status(400).json({ error: 'Uploaded files must contain valid XML text.' });
        return;
      }

      const scanLog = ingestUploadedXmlFiles(sanitized);
      res.json({
        ...buildSyncResponse(scanLog),
        scanLogs: listScanLogs(20),
      });
    } catch {
      res.status(500).json({ error: 'Failed to parse uploaded XML files.' });
    }
  });

  // Manual entry of a VERIFIED filed return (requires confirmation number + date filed)
  app.post('/api/returns/manual', (req, res) => {
    try {
      const b = req.body;
      const formCode = normalizeFormCode(String(b?.formCode || ''));
      const returnPeriod = String(b?.returnPeriod || '').trim();
      const dateFiled = String(b?.dateFiled || '').trim();
      const confirmationNumber = String(b?.confirmationNumber || '').trim();

      if (!formCode || !returnPeriod || !dateFiled || !confirmationNumber) {
        res.status(400).json({
          error: 'Form code, return period, date filed, and confirmation number are required for filed returns.',
        });
        return;
      }

      const yearMatch = /(20\d{2})/.exec(returnPeriod) || /(20\d{2})/.exec(dateFiled);
      const taxableYear = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
      const profile = getProfile();
      const grossSales = Math.max(0, Number(b.grossSales) || 0);
      const taxableIncome = Math.max(0, Number(b.taxableIncome) || 0);
      const taxDue = Math.max(0, Number(b.taxDue) || 0);
      const taxCredits = Math.max(0, Number(b.taxCredits) || 0);
      const penalties = Math.max(0, Number(b.penalties) || 0);
      const amountPayable =
        b.amountPayable !== undefined && b.amountPayable !== ''
          ? Math.max(0, Number(b.amountPayable) || 0)
          : Math.max(0, taxDue - taxCredits + penalties);
      const amountPaid =
        b.amountPaid !== undefined && b.amountPaid !== ''
          ? Math.max(0, Number(b.amountPaid) || 0)
          : amountPayable;

      const fileHash = hashContent(`manual:${formCode}:${returnPeriod}:${confirmationNumber}:${dateFiled}`);
      upsertFiledReturn({
        sourceFile: 'Manual Verified Filing',
        sourcePath: 'manual://entry',
        sourceType: 'manual_entry',
        fileHash,
        formCode,
        formVersion: 'Manual',
        tin: profile.tin || 'Not set',
        branchCode: profile.branchCode || '00000',
        taxpayerName: profile.fullName || 'Taxpayer',
        returnPeriod,
        periodEndDate: String(b.periodEndDate || dateFiled),
        taxableYear,
        dateFiled,
        confirmationNumber,
        grossSales,
        taxableIncome,
        taxDue,
        taxCredits,
        penalties,
        amountPayable,
        amountPaid,
        filingStatus: 'FILED',
        notes: String(b.notes || '').trim(),
      });

      res.status(201).json({
        filedReturns: listFiledReturns(),
        obligations: getObligationsForCurrentState(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to save filed return.' });
    }
  });

  app.delete('/api/returns/:id', (req, res) => {
    try {
      const deleted = deleteFiledReturn(String(req.params.id));
      if (!deleted) {
        res.status(404).json({ error: 'Filed return not found.' });
        return;
      }
      res.json({
        filedReturns: listFiledReturns(),
        obligations: getObligationsForCurrentState(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to delete filed return.' });
    }
  });

  // PDF receipts & email confirmation attachments on filed returns
  app.post('/api/returns/:id/attachments', (req, res) => {
    try {
      const returnId = String(req.params.id);
      const filename = String(req.body?.filename || '');
      const base64 = String(req.body?.base64 || '');

      const validated = validateAttachmentUpload(filename, base64);
      if ('error' in validated) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const storageName = saveAttachmentBuffer(validated.ext, validated.buffer);
      const attachment = addAttachmentRecord({
        returnId,
        filename: validated.safeName,
        mimeType: validated.mimeType,
        sizeBytes: validated.buffer.length,
        storageName,
      });

      if (!attachment) {
        deleteAttachmentFile(storageName);
        res.status(404).json({ error: 'Filed return not found.' });
        return;
      }

      res.status(201).json({
        attachment,
        filedReturns: listFiledReturns(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to save attachment.' });
    }
  });

  app.get('/api/attachments/:id/download', (req, res) => {
    try {
      const record = getAttachmentRecord(String(req.params.id));
      if (!record) {
        res.status(404).json({ error: 'Attachment not found.' });
        return;
      }
      const buffer = readAttachmentBuffer(record.storageName);
      if (!buffer) {
        res.status(404).json({ error: 'Attachment file is missing on disk.' });
        return;
      }
      const safeHeaderName = record.filename.replace(/["\r\n]/g, '_');
      res.status(200);
      res.setHeader('Content-Type', record.mimeType);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Content-Disposition', `attachment; filename="${safeHeaderName}"`);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(buffer);
    } catch {
      res.status(500).json({ error: 'Failed to download attachment.' });
    }
  });

  // Fallback JSON base64 transport for proxies that intercept binary attachment downloads
  app.get('/api/attachments/:id/json-payload', (req, res) => {
    try {
      const record = getAttachmentRecord(String(req.params.id));
      if (!record) {
        res.status(404).json({ error: 'Attachment not found.' });
        return;
      }
      const buffer = readAttachmentBuffer(record.storageName);
      if (!buffer) {
        res.status(404).json({ error: 'Attachment file is missing on disk.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.json({
        filename: record.filename,
        mimeType: record.mimeType,
        sizeBytes: buffer.length,
        base64: buffer.toString('base64'),
      });
    } catch {
      res.status(500).json({ error: 'Failed to serialize attachment.' });
    }
  });

  app.delete('/api/attachments/:id', (req, res) => {
    try {
      const ok = deleteAttachmentRecord(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Attachment not found.' });
        return;
      }
      res.json({ filedReturns: listFiledReturns() });
    } catch {
      res.status(500).json({ error: 'Failed to delete attachment.' });
    }
  });

  // Savings entries CRUD
  app.post('/api/savings/entries', (req, res) => {
    try {
      const b = req.body;
      const allowedTypes = new Set(['deposit', 'withdrawal', 'tax_payment']);
      const entryType = String(b?.entryType || '');
      const amount = Number(b?.amount);
      if (!allowedTypes.has(entryType) || !Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Valid entry type and positive amount are required.' });
        return;
      }
      if (!String(b?.formCode || '').trim() || !String(b?.entryDate || '').trim()) {
        res.status(400).json({ error: 'Form code and entry date are required.' });
        return;
      }

      const entry = addSavingsEntry({
        entryType: entryType as 'deposit' | 'withdrawal' | 'tax_payment',
        formCode: String(b.formCode),
        taxablePeriod: String(b.taxablePeriod || '').trim() || 'General',
        amount: Math.round(amount * 100) / 100,
        entryDate: String(b.entryDate).trim(),
        reference: String(b.reference || '').trim(),
        notes: String(b.notes || '').trim(),
      });

      res.status(201).json({ entry, savingsEntries: listSavingsEntries() });
    } catch {
      res.status(500).json({ error: 'Failed to record savings entry.' });
    }
  });

  app.put('/api/savings/entries/:id', (req, res) => {
    try {
      const b = req.body;
      const updated = updateSavingsEntry(String(req.params.id), {
        entryType: b?.entryType,
        formCode: b?.formCode,
        taxablePeriod: b?.taxablePeriod,
        amount: b?.amount !== undefined ? Number(b.amount) : undefined,
        entryDate: b?.entryDate,
        reference: b?.reference,
        notes: b?.notes,
      });
      if (!updated) {
        res.status(404).json({ error: 'Savings entry not found.' });
        return;
      }
      res.json({ entry: updated, savingsEntries: listSavingsEntries() });
    } catch {
      res.status(500).json({ error: 'Failed to update savings entry.' });
    }
  });

  app.delete('/api/savings/entries/:id', (req, res) => {
    try {
      const ok = deleteSavingsEntry(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Savings entry not found.' });
        return;
      }
      res.json({ savingsEntries: listSavingsEntries() });
    } catch {
      res.status(500).json({ error: 'Failed to delete savings entry.' });
    }
  });

  // Savings targets CRUD
  app.post('/api/savings/targets', (req, res) => {
    try {
      const b = req.body;
      const amount = Number(b?.targetAmount);
      if (!String(b?.formCode || '').trim() || !String(b?.taxablePeriod || '').trim() || !Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Form code, period, and positive target amount are required.' });
        return;
      }
      const target = upsertSavingsTarget({
        id: typeof b?.id === 'string' && b.id ? b.id : undefined,
        formCode: String(b.formCode),
        taxablePeriod: String(b.taxablePeriod),
        dueDate: String(b.dueDate || '').trim(),
        targetAmount: Math.round(amount * 100) / 100,
        notes: String(b.notes || ''),
      });
      res.status(201).json({ target, savingsTargets: listSavingsTargets() });
    } catch {
      res.status(500).json({ error: 'Failed to save savings target.' });
    }
  });

  app.delete('/api/savings/targets/:id', (req, res) => {
    try {
      const ok = deleteSavingsTarget(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Savings target not found.' });
        return;
      }
      res.json({ savingsTargets: listSavingsTargets() });
    } catch {
      res.status(500).json({ error: 'Failed to delete savings target.' });
    }
  });

  // Settings update
  app.put('/api/settings', (req, res) => {
    try {
      const saved = saveSettings(req.body || {});
      res.json({ settings: saved });
    } catch {
      res.status(500).json({ error: 'Failed to save settings.' });
    }
  });

  // Real CSV Export (RFC-4180 + formula-injection neutralization)
  app.get('/api/export/csv', (req, res) => {
    try {
      const scope = String(req.query.scope || 'returns');
      const yearParam = String(req.query.year || 'all');
      const profile = getProfile();
      let filename = 'rjsp-bir-filed-returns.csv';
      let lines: string[] = [];

      if (scope === 'savings') {
        filename = 'rjsp-bir-tax-savings.csv';
        const rows = listSavingsEntries();
        lines.push(
          ['Entry Date', 'Type', 'BIR Form', 'Taxable Period', 'Amount (PHP)', 'Reference', 'Notes']
            .map(csvEscape)
            .join(',')
        );
        for (const r of rows) {
          lines.push(
            [r.entryDate, r.entryType, r.formCode, r.taxablePeriod, r.amount.toFixed(2), r.reference, r.notes]
              .map(csvEscape)
              .join(',')
          );
        }
      } else if (scope === 'obligations') {
        filename = 'rjsp-bir-filing-schedule.csv';
        const rows = getObligationsForCurrentState();
        lines.push(
          ['BIR Form', 'Title', 'Frequency', 'Next Period', 'Due Date', 'Status', 'Last Filed Period', 'Last Filed Date', 'Rule']
            .map(csvEscape)
            .join(',')
        );
        for (const r of rows) {
          lines.push(
            [
              r.formCode,
              r.title,
              r.frequency,
              r.periodLabel,
              r.dueDate || 'As needed',
              r.status,
              r.lastFiledPeriod || '',
              r.lastFiledDate || '',
              r.dueRule,
            ]
              .map(csvEscape)
              .join(',')
          );
        }
      } else {
        const all = listFiledReturns();
        const filtered =
          yearParam !== 'all' && /^\d{4}$/.test(yearParam)
            ? all.filter((r) => r.taxableYear === Number(yearParam))
            : all;

        lines.push(
          [
            'Taxpayer',
            'TIN',
            'BIR Form',
            'Return Period',
            'Taxable Year',
            'Date Filed',
            'Confirmation No.',
            'Gross Sales (PHP)',
            'Taxable Income (PHP)',
            'Tax Due (PHP)',
            'Tax Credits (PHP)',
            'Penalties (PHP)',
            'Amount Payable (PHP)',
            'Amount Paid (PHP)',
            'Source File',
          ]
            .map(csvEscape)
            .join(',')
        );
        for (const r of filtered) {
          lines.push(
            [
              r.taxpayerName || profile.fullName,
              r.tin || profile.tin,
              r.formCode,
              r.returnPeriod,
              r.taxableYear,
              r.dateFiled,
              r.confirmationNumber,
              r.grossSales.toFixed(2),
              r.taxableIncome.toFixed(2),
              r.taxDue.toFixed(2),
              r.taxCredits.toFixed(2),
              r.penalties.toFixed(2),
              r.amountPayable.toFixed(2),
              r.amountPaid.toFixed(2),
              r.sourceFile,
            ]
              .map(csvEscape)
              .join(',')
          );
        }
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send('\uFEFF' + lines.join('\r\n') + '\r\n');
    } catch {
      res.status(500).json({ error: 'Failed to export CSV report.' });
    }
  });

  // Real JSON Backup Export (v2 multi-profile format)
  app.get('/api/export/json', (_req, res) => {
    try {
      const payload = exportFullBackup();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="rjsp-bir-local-backup.json"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(JSON.stringify(payload, null, 2));
    } catch {
      res.status(500).json({ error: 'Failed to export JSON backup.' });
    }
  });

  // Restore JSON Backup (supports both v1 single-profile and v2 multi-profile backups)
  app.post('/api/import/json', (req, res) => {
    try {
      const summary = importFullBackup(req.body);
      refreshDirectoryWatcher();
      res.json({
        summary,
        bootstrap: buildBootstrapPayload(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid backup JSON file.';
      res.status(400).json({ error: message });
    }
  });

  // Reset taxpayer profile and clear all local records
  app.post('/api/data/clear', (_req, res) => {
    try {
      resetProfileAndData();
      refreshDirectoryWatcher();
      res.json(buildBootstrapPayload());
    } catch {
      res.status(500).json({ error: 'Failed to clear local records.' });
    }
  });

  // Windows Build Kit metadata & download (for Web Preview users)
  app.get('/api/build-kit/info', (_req, res) => {
    try {
      const archive = buildOrGetBuildKitArchive(process.cwd());
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        available: true,
        filename: BUILD_KIT_FILENAME,
        sizeBytes: archive.buffer.length,
        generatedAt: archive.generatedAt,
      });
    } catch {
      res.status(500).json({ error: 'Failed to read build kit metadata.' });
    }
  });

  app.get('/api/build-kit/download', (_req, res) => {
    try {
      const archive = buildOrGetBuildKitArchive(process.cwd());
      res.status(200);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(archive.buffer.length));
      res.setHeader('Content-Disposition', `attachment; filename="${BUILD_KIT_FILENAME}"`);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(archive.buffer);
    } catch {
      res.status(500).json({ error: 'Failed to prepare Windows build kit archive.' });
    }
  });

  // Fallback JSON transport for proxies that intercept application/zip attachment responses
  app.get('/api/build-kit/json-payload', (_req, res) => {
    try {
      const archive = buildOrGetBuildKitArchive(process.cwd());
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.json({
        filename: BUILD_KIT_FILENAME,
        sizeBytes: archive.buffer.length,
        base64: archive.buffer.toString('base64'),
      });
    } catch {
      res.status(500).json({ error: 'Failed to serialize Windows build kit archive.' });
    }
  });

  // Mount Vite middleware in dev or static files in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(resolveAppRootDir(), 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`RJSP BIR server listening on http://${HOST}:${PORT}`);

    // Run startup eBIRForms auto-sync and directory watcher after HTTP health endpoint is ready
    setTimeout(() => {
      try {
        const current = getProfile();
        if (current.autoSyncEnabled && current.ebirDirectory && fs.existsSync(current.ebirDirectory)) {
          const log = scanDirectoryAndSync(current.ebirDirectory, 'startup');
          console.log(`[server] Startup auto-sync: ${log.message}`);
        }
        refreshDirectoryWatcher();
      } catch (err) {
        console.error('[server] Startup auto-sync error:', err);
      }
    }, 150);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RJSP BIR server:', err);
  process.exit(1);
});
