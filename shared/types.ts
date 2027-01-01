/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type TaxRegime =
  | '8_percent'
  | 'graduated_osd'
  | 'graduated_itemized'
  | 'corporate_rcit'
  | 'exempt';

export type TaxpayerClassification =
  | 'Individual - Self-Employed / Professional'
  | 'Individual - Mixed Income Earner'
  | 'Individual - Sole Proprietorship'
  | 'Non-Individual - Corporation'
  | 'Non-Individual - Partnership';

export type VatStatus = 'Non-VAT (Percentage Tax)' | 'Non-VAT (8% Option)' | 'VAT-Registered';

export type FormFrequency = 'Monthly' | 'Quarterly' | 'Annual' | 'One-Time / Conditional';

export interface BirFormDefinition {
  code: string;
  title: string;
  shortTitle: string;
  category: 'Income Tax' | 'Business Tax' | 'Withholding Tax' | 'Registration';
  frequency: FormFrequency;
  dueRule: string;
  description: string;
  applicableTo: ('individual' | 'non-individual' | 'vat' | 'non-vat' | 'withholding')[];
}

export interface FilingObligation {
  formCode: string;
  title: string;
  frequency: FormFrequency;
  periodLabel: string;
  dueDate: string; // YYYY-MM-DD
  daysUntilDue: number;
  status: 'overdue' | 'due-soon' | 'upcoming' | 'filed';
  dueRule: string;
  lastFiledPeriod?: string;
  lastFiledDate?: string;
}

export interface TaxpayerProfile {
  id: number;
  fullName: string;
  tradeName: string;
  tin: string; // 000-000-000
  branchCode: string; // 00000
  rdoCode: string;
  rdoName: string;
  classification: TaxpayerClassification;
  taxRegime: TaxRegime;
  vatStatus: VatStatus;
  lineOfBusiness: string;
  psicCode: string;
  registrationDate: string; // YYYY-MM-DD
  streetAddress: string;
  barangay: string;
  cityMunicipality: string;
  province: string;
  zipCode: string;
  email: string;
  contactNumber: string;
  requiredForms: string[]; // BIR form codes
  ebirDirectory: string;
  autoSyncEnabled: boolean;
  matchTinOnSync: boolean;
  updatedAt: string;
}

export interface ReturnAttachment {
  id: string;
  returnId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface ProfileSummary {
  id: number;
  fullName: string;
  tradeName: string;
  tin: string;
  branchCode: string;
  rdoCode: string;
  rdoName: string;
  updatedAt: string;
}

export interface CalendarDeadline {
  id: string;
  formCode: string;
  title: string;
  frequency: FormFrequency;
  periodLabel: string;
  dueDate: string; // YYYY-MM-DD
  month: number; // 1..12
  day: number; // 1..31
  daysUntilDue: number;
  status: 'overdue' | 'due-soon' | 'upcoming' | 'filed';
  dueRule: string;
  confirmationNumber?: string;
  dateFiled?: string;
}

export interface FiledReturn {
  id: string;
  sourceFile: string;
  sourcePath: string;
  sourceType: 'ebirforms_xml' | 'manual_entry';
  fileHash: string;
  formCode: string;
  formVersion: string;
  tin: string;
  branchCode: string;
  taxpayerName: string;
  returnPeriod: string; // YYYY-MM or Q1 2026 etc.
  periodEndDate: string; // YYYY-MM-DD
  taxableYear: number;
  dateFiled: string; // YYYY-MM-DD
  confirmationNumber: string;
  grossSales: number;
  taxableIncome: number;
  taxDue: number;
  taxCredits: number;
  penalties: number;
  amountPayable: number;
  amountPaid: number;
  filingStatus: 'FILED';
  notes: string;
  syncedAt: string;
  attachments?: ReturnAttachment[];
}

export interface ParsedReturnResult {
  isValidXml: boolean;
  isFiled: boolean;
  exclusionReason?: string;
  record?: Omit<FiledReturn, 'id' | 'syncedAt' | 'attachments'>;
  rawFormCode?: string;
  rawPeriod?: string;
  rawTin?: string;
}

export interface SavingsEntry {
  id: string;
  entryType: 'deposit' | 'withdrawal' | 'tax_payment';
  formCode: string;
  taxablePeriod: string;
  amount: number;
  entryDate: string; // YYYY-MM-DD
  reference: string;
  notes: string;
  createdAt: string;
}

export interface SavingsTarget {
  id: string;
  formCode: string;
  taxablePeriod: string;
  dueDate: string; // YYYY-MM-DD
  targetAmount: number;
  notes: string;
  updatedAt: string;
}

export interface ScanLogEntry {
  id: number;
  scannedAt: string;
  directory: string;
  trigger: 'startup' | 'manual' | 'profile_update' | 'auto_watch' | 'upload' | 'sample_seed';
  totalFilesFound: number;
  filedImported: number;
  filedUpdated: number;
  draftsExcluded: number;
  nonMatchingTinExcluded: number;
  invalidSkipped: number;
  status: 'ok' | 'directory_not_found' | 'error';
  message: string;
}

export interface DetectedDirectory {
  path: string;
  label: string;
  exists: boolean;
  xmlCount: number;
}

export type AccentTheme = 'emerald' | 'steel' | 'amber' | 'slate';

export interface AppSettings {
  accentTheme: AccentTheme;
  compactTables: boolean;
  autoWatchIntervalSec: number;
  fiscalYearFilter: number | 'all';
  currencySymbol: string;
  deadlineNotificationsEnabled: boolean;
}

export interface BootstrapPayload {
  profile: TaxpayerProfile;
  profiles: ProfileSummary[];
  activeProfileId: number;
  filedReturns: FiledReturn[];
  savingsEntries: SavingsEntry[];
  savingsTargets: SavingsTarget[];
  scanLogs: ScanLogEntry[];
  detectedDirectories: DetectedDirectory[];
  settings: AppSettings;
  dbPath: string;
  usingSampleData: boolean;
  platform: string;
  obligations: FilingObligation[];
}

export interface SyncResponse {
  scanLog: ScanLogEntry;
  filedReturns: FiledReturn[];
  obligations: FilingObligation[];
  detectedDirectories: DetectedDirectory[];
}
