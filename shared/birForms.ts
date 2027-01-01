/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { BirFormDefinition, CalendarDeadline, FiledReturn, FilingObligation } from './types.ts';

export const BIR_FORMS_CATALOG: BirFormDefinition[] = [
  {
    code: '1701Q',
    title: 'Quarterly Income Tax Return (Individuals, Estates & Trusts)',
    shortTitle: 'Quarterly Income Tax',
    category: 'Income Tax',
    frequency: 'Quarterly',
    dueRule: 'Q1: May 15 · Q2: Aug 15 · Q3: Nov 15',
    description:
      'Filed by self-employed individuals, professionals, and mixed-income earners for the first three quarters of the taxable year.',
    applicableTo: ['individual'],
  },
  {
    code: '1701A',
    title: 'Annual Income Tax Return (8% Flat Rate or OSD)',
    shortTitle: 'Annual Income Tax (8%/OSD)',
    category: 'Income Tax',
    frequency: 'Annual',
    dueRule: 'April 15 following the taxable year',
    description:
      'Annual ITR for individuals earning purely from business/profession under the 8% income tax rate or graduated rates with Optional Standard Deduction.',
    applicableTo: ['individual', 'non-vat'],
  },
  {
    code: '1701',
    title: 'Annual Income Tax Return (Itemized / Mixed Income)',
    shortTitle: 'Annual Income Tax (Full)',
    category: 'Income Tax',
    frequency: 'Annual',
    dueRule: 'April 15 following the taxable year',
    description:
      'Annual ITR for individuals, estates, and trusts using itemized deductions or earning mixed compensation and business income.',
    applicableTo: ['individual'],
  },
  {
    code: '2551Q',
    title: 'Quarterly Percentage Tax Return',
    shortTitle: 'Quarterly Percentage Tax',
    category: 'Business Tax',
    frequency: 'Quarterly',
    dueRule: '25th day following the close of each taxable quarter',
    description:
      'Filed by Non-VAT taxpayers whose gross annual sales/receipts do not exceed ₱3,000,000 (not opting for the 8% flat income tax rate).',
    applicableTo: ['individual', 'non-individual', 'non-vat'],
  },
  {
    code: '2550Q',
    title: 'Quarterly Value-Added Tax Return',
    shortTitle: 'Quarterly VAT Return',
    category: 'Business Tax',
    frequency: 'Quarterly',
    dueRule: '25th day following the close of each taxable quarter',
    description:
      'Filed by VAT-registered taxpayers reporting output VAT and creditable input VAT each quarter.',
    applicableTo: ['individual', 'non-individual', 'vat'],
  },
  {
    code: '0619-E',
    title: 'Monthly Remittance Form of Creditable Income Taxes Withheld (Expanded)',
    shortTitle: 'Monthly Expanded WHT',
    category: 'Withholding Tax',
    frequency: 'Monthly',
    dueRule: '10th day of the following month (Months 1 & 2 of each quarter)',
    description:
      'Remittance of expanded withholding taxes on rental, professional fees, and supplier payments for the first two months of each quarter.',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '1601-EQ',
    title: 'Quarterly Remittance Return of Creditable Income Taxes Withheld (Expanded)',
    shortTitle: 'Quarterly Expanded WHT',
    category: 'Withholding Tax',
    frequency: 'Quarterly',
    dueRule: 'Last day of the month following the close of each quarter',
    description:
      'Quarterly reconciliation and remittance of expanded withholding taxes along with the Quarterly Alphalist of Payees (QAP).',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '1601-C',
    title: 'Monthly Remittance Return of Income Taxes Withheld on Compensation',
    shortTitle: 'Monthly Compensation WHT',
    category: 'Withholding Tax',
    frequency: 'Monthly',
    dueRule: '10th day of the following month (Jan 15 for December)',
    description:
      'Filed by employers withholding income tax from employee salaries and compensation.',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '1604-E',
    title: 'Annual Information Return of Creditable Income Taxes Withheld (Expanded)',
    shortTitle: 'Annual Expanded WHT Info',
    category: 'Withholding Tax',
    frequency: 'Annual',
    dueRule: 'March 1 following the calendar year',
    description:
      'Annual summary of expanded withholding taxes remitted during the prior year.',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '1604-C',
    title: 'Annual Information Return of Income Taxes Withheld on Compensation',
    shortTitle: 'Annual Compensation Info',
    category: 'Withholding Tax',
    frequency: 'Annual',
    dueRule: 'January 31 following the calendar year',
    description:
      'Annual employer summary of compensation income taxes withheld and employee alphalist.',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '1702Q',
    title: 'Quarterly Income Tax Return for Corporations & Partnerships',
    shortTitle: 'Corporate Quarterly ITR',
    category: 'Income Tax',
    frequency: 'Quarterly',
    dueRule: '60 days following the close of each of the first 3 quarters',
    description:
      'Quarterly income tax filing for domestic and resident foreign corporations and taxable partnerships.',
    applicableTo: ['non-individual'],
  },
  {
    code: '1702-RT',
    title: 'Annual Income Tax Return for Corporations (Regular Rate)',
    shortTitle: 'Corporate Annual ITR',
    category: 'Income Tax',
    frequency: 'Annual',
    dueRule: '15th day of the 4th month following close of taxable year (Apr 15)',
    description:
      'Annual income tax return for corporations subject only to regular corporate income tax rate.',
    applicableTo: ['non-individual'],
  },
  {
    code: '1600-PT',
    title: 'Monthly Remittance Return of Other Percentage Taxes Withheld',
    shortTitle: 'Monthly Percentage Tax WHT',
    category: 'Withholding Tax',
    frequency: 'Monthly',
    dueRule: '10th day of the following month',
    description:
      'Monthly withholding tax return (including v2018 revision) for percentage taxes withheld on government money payments.',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '1600-VT',
    title: 'Monthly Remittance Return of Value-Added Tax Withheld',
    shortTitle: 'Monthly VAT Withheld',
    category: 'Withholding Tax',
    frequency: 'Monthly',
    dueRule: '10th day of the following month',
    description:
      'Monthly withholding tax return (including v2018 revision) for VAT withheld on government payments and non-resident payees.',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '0619-F',
    title: 'Monthly Remittance Form of Final Income Taxes Withheld',
    shortTitle: 'Monthly Final WHT',
    category: 'Withholding Tax',
    frequency: 'Monthly',
    dueRule: '10th day of the following month (Months 1 & 2 of each quarter)',
    description:
      'Remittance of final income taxes withheld for the first two months of each quarter.',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '1601-FQ',
    title: 'Quarterly Remittance Return of Final Income Taxes Withheld',
    shortTitle: 'Quarterly Final WHT',
    category: 'Withholding Tax',
    frequency: 'Quarterly',
    dueRule: 'Last day of the month following the close of each quarter',
    description:
      'Quarterly reconciliation and remittance of final income taxes withheld.',
    applicableTo: ['individual', 'non-individual', 'withholding'],
  },
  {
    code: '2550M',
    title: 'Monthly Value-Added Tax Declaration',
    shortTitle: 'Monthly VAT Return',
    category: 'Business Tax',
    frequency: 'Monthly',
    dueRule: '20th day following the close of the month (legacy pre-2023 periods)',
    description:
      'Monthly VAT declaration used prior to quarterly-only VAT filing under the TRAIN Law.',
    applicableTo: ['individual', 'non-individual', 'vat'],
  },
  {
    code: '1700',
    title: 'Annual Income Tax Return (Purely Compensation Income)',
    shortTitle: 'Annual Compensation ITR',
    category: 'Income Tax',
    frequency: 'Annual',
    dueRule: 'April 15 following the taxable year',
    description:
      'Annual income tax return for individuals earning purely compensation income from two or more employers.',
    applicableTo: ['individual'],
  },
  {
    code: '1702-EX',
    title: 'Annual Income Tax Return for Exempt Corporations',
    shortTitle: 'Corporate Annual ITR (Exempt)',
    category: 'Income Tax',
    frequency: 'Annual',
    dueRule: '15th day of the 4th month following close of taxable year (Apr 15)',
    description:
      'Annual income tax return for corporations and partnerships exempt under the Tax Code or special laws.',
    applicableTo: ['non-individual'],
  },
  {
    code: '1702-MX',
    title: 'Annual Income Tax Return for Corporations with Mixed Income',
    shortTitle: 'Corporate Annual ITR (Mixed)',
    category: 'Income Tax',
    frequency: 'Annual',
    dueRule: '15th day of the 4th month following close of taxable year (Apr 15)',
    description:
      'Annual income tax return for corporations subject to multiple income tax rates or special/regular regimes.',
    applicableTo: ['non-individual'],
  },
  {
    code: '0605',
    title: 'Payment Form (Other Payments / Voluntary / Deficiency)',
    shortTitle: 'Payment Form',
    category: 'Registration',
    frequency: 'One-Time / Conditional',
    dueRule: 'On or before applicable payment date (ARF repealed under EOPT Act)',
    description:
      'General BIR payment form for penalties, compromise fees, or other tax payments. Annual Registration Fee (₱500) was ceased effective Jan 2024 under EOPT Act.',
    applicableTo: ['individual', 'non-individual'],
  },
];

export const FORM_BY_CODE: Record<string, BirFormDefinition> = Object.fromEntries(
  BIR_FORMS_CATALOG.map((f) => [f.code.toUpperCase(), f])
);

/**
 * Extracts a BIR form revision suffix such as "v2018" from codes like "1600PTv2018"
 * or "1701Qv2018". Note: this is the BIR form revision/version, NOT the return period year.
 */
export function extractFormRevision(code: string): string {
  const match = /(v20\d{2})$/i.exec(String(code ?? '').trim());
  return match ? `v${match[1].slice(1)}` : '';
}

export function normalizeFormCode(code: string): string {
  const cleaned = code
    .toUpperCase()
    .replace(/^BIR\s*(FORM)?\s*/i, '')
    .replace(/V20\d{2}$/i, '')
    .replace(/[^A-Z0-9-]/g, '')
    .trim();

  // Common eBIRForms aliases
  const compact = cleaned.replace(/-/g, '');
  if (compact === '0619E' || compact === '619E') return '0619-E';
  if (compact === '0619F' || compact === '619F') return '0619-F';
  if (compact === '1600PT') return '1600-PT';
  if (compact === '1600VT') return '1600-VT';
  if (compact === '1601EQ') return '1601-EQ';
  if (compact === '1601FQ') return '1601-FQ';
  if (compact === '1601C') return '1601-C';
  if (compact === '1604E') return '1604-E';
  if (compact === '1604C') return '1604-C';
  if (compact === '1702RT') return '1702-RT';
  if (compact === '1702EX') return '1702-EX';
  if (compact === '1702MX') return '1702-MX';
  if (compact === '1701Q') return '1701Q';
  if (compact === '1701A') return '1701A';
  if (compact === '1701') return '1701';
  if (compact === '1700') return '1700';
  if (compact === '2551Q') return '2551Q';
  if (compact === '2550Q') return '2550Q';
  if (compact === '2550M') return '2550M';
  if (compact === '1702Q') return '1702Q';
  if (compact === '0605' || compact === '605') return '0605';
  return cleaned;
}

export function normalizeTin(tin: string): string {
  const digits = (tin || '').replace(/\D/g, '');
  return digits.slice(0, 9);
}

export function formatTin(tin: string, branchCode?: string): string {
  const digits = (tin || '').replace(/\D/g, '');
  if (!digits) return 'Not set';
  const base = digits.slice(0, 9);
  const parts = [base.slice(0, 3), base.slice(3, 6), base.slice(6, 9)].filter(Boolean);
  const formattedBase = parts.join('-');
  if (branchCode && branchCode.trim()) {
    const cleanBranch = branchCode.replace(/\D/g, '').padStart(5, '0').slice(0, 5);
    return `${formattedBase}-${cleanBranch}`;
  }
  return formattedBase;
}

export interface EbirTaxpayerNameParts {
  lastName: string;
  firstName: string;
  middleName: string;
}

/**
 * Formats an individual taxpayer name following the eBIRForms standard:
 * "Last Name, First Name, Middle Name" (omitting middle name if blank).
 */
export function formatEbirTaxpayerName(parts: {
  lastName?: string;
  firstName?: string;
  middleName?: string;
}): string {
  const last = String(parts.lastName ?? '').trim().replace(/\s+/g, ' ');
  const first = String(parts.firstName ?? '').trim().replace(/\s+/g, ' ');
  const middle = String(parts.middleName ?? '').trim().replace(/\s+/g, ' ');
  return [last, first, middle].filter(Boolean).join(', ');
}

/**
 * Parses an eBIRForms taxpayer name ("Last Name, First Name, Middle Name") into parts.
 * If no comma is present, preserves the value in lastName only when empty otherwise
 * splits cautiously so the user can review/adjust before saving.
 */
export function parseEbirTaxpayerName(fullName: string): EbirTaxpayerNameParts {
  const cleaned = String(fullName ?? '').trim();
  if (!cleaned) {
    return { lastName: '', firstName: '', middleName: '' };
  }
  if (cleaned.includes(',')) {
    const segments = cleaned.split(',').map((s) => s.trim().replace(/\s+/g, ' '));
    return {
      lastName: segments[0] ?? '',
      firstName: segments[1] ?? '',
      middleName: segments.slice(2).filter(Boolean).join(' '),
    };
  }
  return {
    lastName: cleaned,
    firstName: '',
    middleName: '',
  };
}

/**
 * Normalizes comma spacing for "Last Name, First Name, Middle Name" strings
 * while leaving non-comma entity names untouched.
 */
export function normalizeEbirIndividualName(rawName: string): string {
  const trimmed = String(rawName ?? '').trim();
  if (!trimmed) return '';
  if (!trimmed.includes(',')) return trimmed.replace(/\s+/g, ' ');
  return trimmed
    .split(',')
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .join(', ');
}

function toIsoDate(year: number, month1Based: number, day: number): string {
  const dt = new Date(Date.UTC(year, month1Based - 1, day));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function lastDayOfMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function diffDaysUtc(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

function todayIsoFromDate(ref: Date): string {
  const y = ref.getFullYear();
  const m = String(ref.getMonth() + 1).padStart(2, '0');
  const d = String(ref.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface DueCandidate {
  dueDate: string;
  periodLabel: string;
}

export function getDueCandidatesForYear(formCode: string, year: number): DueCandidate[] {
  const code = normalizeFormCode(formCode);
  const y = year;
  switch (code) {
    case '1701Q':
      return [
        { periodLabel: `Q1 ${y}`, dueDate: toIsoDate(y, 5, 15) },
        { periodLabel: `Q2 ${y}`, dueDate: toIsoDate(y, 8, 15) },
        { periodLabel: `Q3 ${y}`, dueDate: toIsoDate(y, 11, 15) },
      ];
    case '1701A':
    case '1701':
    case '1700':
    case '1702-RT':
    case '1702-EX':
    case '1702-MX':
      return [{ periodLabel: `FY ${y - 1}`, dueDate: toIsoDate(y, 4, 15) }];
    case '2551Q':
    case '2550Q':
      return [
        { periodLabel: `Q4 ${y - 1}`, dueDate: toIsoDate(y, 1, 25) },
        { periodLabel: `Q1 ${y}`, dueDate: toIsoDate(y, 4, 25) },
        { periodLabel: `Q2 ${y}`, dueDate: toIsoDate(y, 7, 25) },
        { periodLabel: `Q3 ${y}`, dueDate: toIsoDate(y, 10, 25) },
      ];
    case '1601-EQ':
    case '1601-FQ':
      return [
        { periodLabel: `Q4 ${y - 1}`, dueDate: toIsoDate(y, 1, lastDayOfMonth(y, 1)) },
        { periodLabel: `Q1 ${y}`, dueDate: toIsoDate(y, 4, lastDayOfMonth(y, 4)) },
        { periodLabel: `Q2 ${y}`, dueDate: toIsoDate(y, 7, lastDayOfMonth(y, 7)) },
        { periodLabel: `Q3 ${y}`, dueDate: toIsoDate(y, 10, lastDayOfMonth(y, 10)) },
      ];
    case '0619-E':
    case '0619-F': {
      const months = [
        { dueMonth: 2, label: `Jan ${y}` },
        { dueMonth: 3, label: `Feb ${y}` },
        { dueMonth: 5, label: `Apr ${y}` },
        { dueMonth: 6, label: `May ${y}` },
        { dueMonth: 8, label: `Jul ${y}` },
        { dueMonth: 9, label: `Aug ${y}` },
        { dueMonth: 11, label: `Oct ${y}` },
        { dueMonth: 12, label: `Nov ${y}` },
      ];
      return months.map((m) => ({ periodLabel: m.label, dueDate: toIsoDate(y, m.dueMonth, 10) }));
    }
    case '1600-PT':
    case '1600-VT': {
      const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const list: DueCandidate[] = [{ periodLabel: `Dec ${y - 1}`, dueDate: toIsoDate(y, 1, 10) }];
      for (let m = 1; m <= 11; m++) {
        list.push({ periodLabel: `${names[m - 1]} ${y}`, dueDate: toIsoDate(y, m + 1, 10) });
      }
      return list;
    }
    case '2550M': {
      const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const list: DueCandidate[] = [{ periodLabel: `Dec ${y - 1}`, dueDate: toIsoDate(y, 1, 20) }];
      for (let m = 1; m <= 11; m++) {
        list.push({ periodLabel: `${names[m - 1]} ${y}`, dueDate: toIsoDate(y, m + 1, 20) });
      }
      return list;
    }
    case '1601-C': {
      const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const list: DueCandidate[] = [{ periodLabel: `Dec ${y - 1}`, dueDate: toIsoDate(y, 1, 15) }];
      for (let m = 1; m <= 11; m++) {
        list.push({ periodLabel: `${names[m - 1]} ${y}`, dueDate: toIsoDate(y, m + 1, 10) });
      }
      return list;
    }
    case '1604-E':
      return [{ periodLabel: `FY ${y - 1}`, dueDate: toIsoDate(y, 3, 1) }];
    case '1604-C':
      return [{ periodLabel: `FY ${y - 1}`, dueDate: toIsoDate(y, 1, 31) }];
    case '1702Q':
      return [
        { periodLabel: `Q1 ${y}`, dueDate: toIsoDate(y, 5, 30) },
        { periodLabel: `Q2 ${y}`, dueDate: toIsoDate(y, 8, 29) },
        { periodLabel: `Q3 ${y}`, dueDate: toIsoDate(y, 11, 29) },
      ];
    default:
      return [];
  }
}

export function getNextDueCandidate(formCode: string, referenceDate: Date = new Date()): DueCandidate | null {
  const refIso = todayIsoFromDate(referenceDate);
  const year = referenceDate.getFullYear();
  const candidates = [
    ...getDueCandidatesForYear(formCode, year),
    ...getDueCandidatesForYear(formCode, year + 1),
  ];
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return candidates.find((c) => c.dueDate >= refIso) ?? candidates[candidates.length - 1] ?? null;
}

export function computeAnnualComplianceCalendar(
  requiredForms: string[],
  filedReturns: FiledReturn[],
  year: number,
  referenceDate: Date = new Date()
): CalendarDeadline[] {
  const refIso = todayIsoFromDate(referenceDate);
  const deadlines: CalendarDeadline[] = [];
  const seenForms = new Set<string>();

  for (const rawCode of requiredForms) {
    const code = normalizeFormCode(rawCode);
    if (!code || seenForms.has(code)) continue;
    seenForms.add(code);

    const def = FORM_BY_CODE[code];
    if (!def) continue;

    const matchingReturns = filedReturns.filter((r) => normalizeFormCode(r.formCode) === code);
    const items = getDueCandidatesForYear(code, year);

    for (const item of items) {
      const [, mStr, dStr] = item.dueDate.split('-');
      const daysUntilDue = diffDaysUtc(refIso, item.dueDate);
      const filed = matchingReturns.find(
        (r) => r.returnPeriod.toLowerCase().trim() === item.periodLabel.toLowerCase().trim()
      );

      let status: CalendarDeadline['status'] = 'upcoming';
      if (filed) {
        status = 'filed';
      } else if (daysUntilDue < 0) {
        status = 'overdue';
      } else if (daysUntilDue <= 30) {
        status = 'due-soon';
      }

      deadlines.push({
        id: `${code}-${item.dueDate}`,
        formCode: def.code,
        title: def.shortTitle,
        frequency: def.frequency,
        periodLabel: item.periodLabel,
        dueDate: item.dueDate,
        month: Number(mStr),
        day: Number(dStr),
        daysUntilDue,
        status,
        dueRule: def.dueRule,
        confirmationNumber: filed?.confirmationNumber,
        dateFiled: filed?.dateFiled,
      });
    }
  }

  return deadlines.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.formCode.localeCompare(b.formCode));
}

export function computeUpcomingObligations(
  requiredForms: string[],
  filedReturns: FiledReturn[],
  referenceDate: Date = new Date()
): FilingObligation[] {
  const refIso = todayIsoFromDate(referenceDate);
  const obligations: FilingObligation[] = [];
  const seen = new Set<string>();

  for (const rawCode of requiredForms) {
    const code = normalizeFormCode(rawCode);
    if (!code || seen.has(code)) continue;
    seen.add(code);

    const def = FORM_BY_CODE[code];
    if (!def) continue;

    const matchingReturns = filedReturns
      .filter((r) => normalizeFormCode(r.formCode) === code)
      .sort((a, b) => b.dateFiled.localeCompare(a.dateFiled));
    const latest = matchingReturns[0];

    const candidate = getNextDueCandidate(code, referenceDate);
    if (!candidate) {
      obligations.push({
        formCode: def.code,
        title: def.shortTitle,
        frequency: def.frequency,
        periodLabel: 'As needed',
        dueDate: '',
        daysUntilDue: 999,
        status: 'upcoming',
        dueRule: def.dueRule,
        lastFiledPeriod: latest?.returnPeriod,
        lastFiledDate: latest?.dateFiled,
      });
      continue;
    }

    const daysUntilDue = diffDaysUtc(refIso, candidate.dueDate);
    const alreadyFiledThisPeriod = matchingReturns.some(
      (r) => r.returnPeriod.toLowerCase().trim() === candidate.periodLabel.toLowerCase().trim()
    );

    let status: FilingObligation['status'] = 'upcoming';
    if (alreadyFiledThisPeriod) {
      status = 'filed';
    } else if (daysUntilDue < 0) {
      status = 'overdue';
    } else if (daysUntilDue <= 30) {
      status = 'due-soon';
    }

    obligations.push({
      formCode: def.code,
      title: def.shortTitle,
      frequency: def.frequency,
      periodLabel: candidate.periodLabel,
      dueDate: candidate.dueDate,
      daysUntilDue,
      status,
      dueRule: def.dueRule,
      lastFiledPeriod: latest?.returnPeriod,
      lastFiledDate: latest?.dateFiled,
    });
  }

  return obligations.sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return a.formCode.localeCompare(b.formCode);
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });
}

export function formatPhp(amount: number, symbol = '₱'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateReadable(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export const RDO_PRESETS = [
  // RR 1 — Calasiao, Pangasinan
  { code: '001', name: 'Laoag City, Ilocos Norte' },
  { code: '002', name: 'Vigan City, Ilocos Sur' },
  { code: '003', name: 'San Fernando City, La Union' },
  { code: '004', name: 'Calasiao, Central Pangasinan' },
  { code: '005', name: 'Alaminos City, West Pangasinan' },
  { code: '006', name: 'Urdaneta City, East Pangasinan' },

  // RR 2 — Cordillera Administrative Region (CAR)
  { code: '007', name: 'Bangued, Abra' },
  { code: '008', name: 'Baguio City' },
  { code: '009', name: 'La Trinidad, Benguet' },
  { code: '010', name: 'Bontoc, Mountain Province' },
  { code: '011', name: 'Tabuk City, Kalinga' },
  { code: '012', name: 'Lagawe, Ifugao' },

  // RR 3 — Tuguegarao City, Cagayan
  { code: '013', name: 'Tuguegarao City, Cagayan' },
  { code: '014', name: 'Bayombong, Nueva Vizcaya' },
  { code: '015', name: 'Naguilian, Isabela' },
  { code: '016', name: 'Cabarroguis, Quirino' },

  // RR 4 — City of San Fernando, Pampanga
  { code: '017A', name: 'Tarlac City, Tarlac' },
  { code: '017B', name: 'Paniqui, Tarlac' },
  { code: '018', name: 'Olongapo City, Zambales' },
  { code: '019', name: 'Subic Bay Freeport Zone' },
  { code: '020', name: 'Balanga City, Bataan' },
  { code: '021A', name: 'Angeles City, North Pampanga' },
  { code: '021B', name: 'San Fernando City, South Pampanga' },
  { code: '021C', name: 'Clark Freeport Zone' },
  { code: '022', name: 'Baler, Aurora' },
  { code: '023A', name: 'Talavera, North Nueva Ecija' },
  { code: '023B', name: 'Cabanatuan City, South Nueva Ecija' },

  // RR 5 — Caloocan City
  { code: '024', name: 'Valenzuela City' },
  { code: '025A', name: 'Plaridel, Bulacan' },
  { code: '025B', name: 'Sta. Maria, Bulacan' },
  { code: '026', name: 'Malabon-Navotas' },
  { code: '027', name: 'Caloocan City' },

  // RR 7A — Quezon City
  { code: '028', name: 'Novaliches' },
  { code: '038', name: 'North Quezon City' },
  { code: '039', name: 'South Quezon City' },
  { code: '040', name: 'Cubao' },

  // RR 6 — City of Manila
  { code: '029', name: 'Tondo-San Nicolas' },
  { code: '030', name: 'Binondo' },
  { code: '031', name: 'Sta. Cruz, Manila' },
  { code: '032', name: 'Quiapo-Sampaloc-San Miguel-Sta. Mesa' },
  { code: '033', name: 'Intramuros-Ermita-Malate' },
  { code: '034', name: 'Paco-Pandacan-Sta. Ana-San Andres' },

  // MIMAROPA / Region IV-B (RR 6 / RR 9B historic numbering)
  { code: '035', name: 'Odiongan, Romblon' },
  { code: '036', name: 'Puerto Princesa City, Palawan' },
  { code: '037', name: 'San Jose, Occidental Mindoro' },

  // RR 7B — East NCR
  { code: '041', name: 'Mandaluyong City' },
  { code: '042', name: 'San Juan City' },
  { code: '043', name: 'Pasig City' },
  { code: '045', name: 'Marikina City' },
  { code: '046', name: 'Cainta-Taytay, Rizal' },

  // RR 8A — Makati City
  { code: '047', name: 'East Makati' },
  { code: '048', name: 'West Makati' },
  { code: '049', name: 'North Makati' },
  { code: '050', name: 'South Makati' },

  // RR 8B — South NCR
  { code: '044', name: 'Taguig-Pateros' },
  { code: '051', name: 'Pasay City' },
  { code: '052', name: 'Parañaque City' },
  { code: '053A', name: 'Las Piñas City' },
  { code: '053B', name: 'Muntinlupa City' },

  // RR 9A — CaBaMiRo (Cavite / Batangas / Mindoro / Romblon)
  { code: '054A', name: 'Trece Martires City, East Cavite' },
  { code: '054B', name: 'Bacoor City, West Cavite' },
  { code: '058', name: 'Batangas City, West Batangas' },
  { code: '059', name: 'Lipa City, East Batangas' },
  { code: '063', name: 'Calapan City, Oriental Mindoro' },

  // RR 9B — LaQueMar (Laguna / Quezon / Marinduque)
  { code: '055', name: 'San Pablo City, East Laguna' },
  { code: '056', name: 'Calamba City, Central Laguna' },
  { code: '057', name: 'Biñan City, West Laguna' },
  { code: '060', name: 'Lucena City, North Quezon' },
  { code: '061', name: 'Gumaca, South Quezon' },
  { code: '062', name: 'Boac, Marinduque' },

  // RR 10 — Legazpi City, Bicol Region
  { code: '064', name: 'Talisay, Camarines Norte' },
  { code: '065', name: 'Naga City, Camarines Sur' },
  { code: '066', name: 'Iriga City, Camarines Sur' },
  { code: '067', name: 'Legazpi City, Albay' },
  { code: '068', name: 'Sorsogon City, Sorsogon' },
  { code: '069', name: 'Virac, Catanduanes' },
  { code: '070', name: 'Masbate City, Masbate' },

  // RR 11 — Iloilo City
  { code: '071', name: 'Kalibo, Aklan' },
  { code: '072', name: 'Roxas City, Capiz' },
  { code: '073', name: 'San Jose, Antique' },
  { code: '074', name: 'Iloilo City' },
  { code: '075', name: 'Zarraga, Iloilo' },

  // RR 12 — Bacolod City
  { code: '076', name: 'Victorias City, Negros Occidental' },
  { code: '077', name: 'Bacolod City' },
  { code: '078', name: 'Binalbagan, Negros Occidental' },
  { code: '079', name: 'Dumaguete City, Negros Oriental' },

  // RR 13 — Cebu City
  { code: '080', name: 'Mandaue City' },
  { code: '081', name: 'Cebu City North' },
  { code: '082', name: 'Cebu City South' },
  { code: '083', name: 'Talisay City, Cebu' },
  { code: '084', name: 'Tagbilaran City, Bohol' },

  // RR 14 — Eastern Visayas
  { code: '085', name: 'Catarman, Northern Samar' },
  { code: '086', name: 'Borongan City, Eastern Samar' },
  { code: '087', name: 'Calbayog City, Samar' },
  { code: '088', name: 'Tacloban City, Leyte' },
  { code: '089', name: 'Ormoc City, Leyte' },
  { code: '090', name: 'Maasin City, Southern Leyte' },

  // RR 15 — Zamboanga City
  { code: '091', name: 'Dipolog City, Zamboanga del Norte' },
  { code: '092', name: 'Pagadian City, Zamboanga del Sur' },
  { code: '093A', name: 'Zamboanga City' },
  { code: '093B', name: 'Ipil, Zamboanga Sibugay' },
  { code: '094', name: 'Isabela City, Basilan' },
  { code: '095', name: 'Jolo, Sulu' },
  { code: '096', name: 'Bongao, Tawi-Tawi' },

  // RR 16 — Cagayan de Oro City
  { code: '097', name: 'Gingoog City, Misamis Oriental' },
  { code: '098', name: 'Cagayan de Oro City' },
  { code: '099', name: 'Malaybalay City, Bukidnon' },
  { code: '100', name: 'Ozamiz City, Misamis Occidental' },
  { code: '101', name: 'Iligan City, Lanao del Norte' },
  { code: '102', name: 'Marawi City, Lanao del Sur' },

  // RR 17 — Butuan City (Caraga)
  { code: '103', name: 'Butuan City, Agusan del Norte' },
  { code: '104', name: 'Bayugan City, Agusan del Sur' },
  { code: '105', name: 'Surigao City, Surigao del Norte' },
  { code: '106', name: 'Tandag City, Surigao del Sur' },

  // RR 18 — Koronadal City
  { code: '107', name: 'Cotabato City' },
  { code: '108', name: 'Kidapawan City, North Cotabato' },
  { code: '109', name: 'Tacurong City, Sultan Kudarat' },
  { code: '110', name: 'General Santos City' },
  { code: '111', name: 'Koronadal City, South Cotabato' },

  // RR 19 — Davao City
  { code: '112', name: 'Tagum City, Davao del Norte' },
  { code: '113A', name: 'West Davao City' },
  { code: '113B', name: 'East Davao City' },
  { code: '114', name: 'Mati City, Davao Oriental' },
  { code: '115', name: 'Digos City, Davao del Sur' },

  // Large Taxpayers Service (LTS) Divisions
  { code: '116', name: 'Regular LT Audit Division I' },
  { code: '121', name: 'Excise LT Regulatory Division I' },
  { code: '122', name: 'Large Taxpayers District Office — Makati' },
  { code: '123', name: 'Large Taxpayers District Office — Cebu' },
  { code: '124', name: 'Excise LT Regulatory Division II' },
  { code: '125', name: 'Regular LT Audit Division II' },
  { code: '126', name: 'Regular LT Audit Division III' },
  { code: '132', name: 'East Davao / Special LT Unit' },
].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
