/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { formatTin, normalizeFormCode, normalizeTin } from './birForms.ts';
import type { ParsedReturnResult } from './types.ts';

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCharCode(code) : '';
    })
    .replace(/&amp;/g, '&');
}

/**
 * Safely strips DOCTYPE/ENTITY declarations to prevent entity expansion attacks
 * and extracts flat tag key/value pairs from eBIRForms XML files.
 */
export function extractXmlTags(xmlContent: string): Map<string, string> {
  const tags = new Map<string, string>();
  if (!xmlContent || typeof xmlContent !== 'string') return tags;

  // Reject DOCTYPE / ENTITY definitions outright for safe parsing
  const sanitized = xmlContent
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '');

  // Match leaf elements (no nested "<" inside text value unless CDATA)
  // Avoid adjacent \s* + [^<]* + \s* which causes O(N^3) backtracking on unclosed tags
  const leafPattern = /<([A-Za-z0-9_.:-]+)(?:\s[^>]*)?>(?:\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*|([^<]*))<\/\1>/g;
  let match: RegExpExecArray | null;
  while ((match = leafPattern.exec(sanitized)) !== null) {
    const rawName = match[1].includes(':') ? match[1].split(':').pop()! : match[1];
    const key = rawName.toLowerCase();
    const rawVal = match[2] !== undefined ? match[2] : (match[3] ?? '');
    const value = decodeXmlEntities(rawVal).trim();
    if (!tags.has(key) || (value !== '' && tags.get(key) === '')) {
      tags.set(key, value);
    }
  }

  // Also inspect root or element attributes (e.g. <Return formCode="1701Q" status="FILED">)
  const attrTagPattern = /<([A-Za-z0-9_.:-]+)\s+([^>]*?)>/g;
  while ((match = attrTagPattern.exec(sanitized)) !== null) {
    const attrsStr = match[2].replace(/\/\s*$/, '');
    const attrPattern = /([A-Za-z0-9_:-]+)\s*=\s*"([^"]*)"/g;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrPattern.exec(attrsStr)) !== null) {
      const aKey = attrMatch[1].toLowerCase();
      const aVal = decodeXmlEntities(attrMatch[2]).trim();
      if (!tags.has(aKey) && aVal !== '') {
        tags.set(aKey, aVal);
      }
    }
  }

  return tags;
}

function pickTag(tags: Map<string, string>, keys: string[]): string {
  for (const k of keys) {
    const val = tags.get(k.toLowerCase());
    if (val !== undefined && val.trim() !== '') {
      return val.trim();
    }
  }
  return '';
}

function parseMoney(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₱,\s]/g, '').replace(/\(([^)]+)\)/, '-$1');
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function parseIsoDate(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();

  // YYYY-MM-DD or ISO datetime
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // MM/DD/YYYY or MM-DD-YYYY (common in Philippine eBIRForms)
  const phMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(trimmed);
  if (phMatch) {
    const m = phMatch[1].padStart(2, '0');
    const d = phMatch[2].padStart(2, '0');
    const y = phMatch[3];
    return `${y}-${m}-${d}`;
  }

  // YYYYMMDD
  const compactMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(trimmed);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  }

  return '';
}

function derivePeriodFromFilenameOrTags(
  filename: string,
  tags: Map<string, string>,
  formCode: string
): { returnPeriod: string; periodEndDate: string; taxableYear: number } {
  const rawPeriod = pickTag(tags, [
    'returnPeriod',
    'txtReturnPeriod',
    'rtnPeriod',
    'taxablePeriod',
    'period',
    'frmPeriod',
  ]);
  const rawYear = pickTag(tags, ['taxableYear', 'txtYear', 'year', 'yr']);
  const rawQuarter = pickTag(tags, ['quarter', 'txtQuarter', 'qtr', 'radQuarter']);
  const rawMonth = pickTag(tags, ['month', 'txtMonth', 'mo']);

  const parsedEnd = parseIsoDate(rawPeriod);

  // Extract quarter/year from explicit tags or returnPeriod end date
  if (rawYear && rawQuarter && /^\d{4}$/.test(rawYear)) {
    const y = Number(rawYear);
    const qNum = Number(rawQuarter.replace(/\D/g, ''));
    if (qNum >= 1 && qNum <= 4) {
      const endMonths: Record<number, string> = { 1: '03-31', 2: '06-30', 3: '09-30', 4: '12-31' };
      return {
        returnPeriod: `Q${qNum} ${y}`,
        periodEndDate: parsedEnd || `${y}-${endMonths[qNum]}`,
        taxableYear: y,
      };
    }
  }

  if (parsedEnd) {
    const [yStr, mStr] = parsedEnd.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (formCode.endsWith('Q')) {
      const q = Math.ceil(m / 3);
      return { returnPeriod: `Q${q} ${y}`, periodEndDate: parsedEnd, taxableYear: y };
    }
    if (formCode === '1701A' || formCode === '1701' || formCode === '1702-RT' || formCode.startsWith('1604')) {
      return { returnPeriod: `FY ${y}`, periodEndDate: parsedEnd, taxableYear: y };
    }
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return { returnPeriod: `${monthNames[m - 1] || mStr} ${y}`, periodEndDate: parsedEnd, taxableYear: y };
  }

  if (rawPeriod) {
    const yearMatch = /(20\d{2})/.exec(rawPeriod);
    const y = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
    return { returnPeriod: rawPeriod, periodEndDate: `${y}-12-31`, taxableYear: y };
  }

  // Fallback to filename pattern (e.g. 123456789000-1701Q-03312026.xml)
  const fileMatch = /(\d{2})(\d{2})(20\d{2})/.exec(filename);
  if (fileMatch) {
    const m = Number(fileMatch[1]);
    const d = Number(fileMatch[2]);
    const y = Number(fileMatch[3]);
    const endDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (formCode.endsWith('Q')) {
      const q = Math.ceil(m / 3);
      return { returnPeriod: `Q${q} ${y}`, periodEndDate: endDate, taxableYear: y };
    }
    if (formCode === '1701A' || formCode === '1701' || formCode === '1702-RT') {
      return { returnPeriod: `FY ${y}`, periodEndDate: endDate, taxableYear: y };
    }
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return { returnPeriod: `${monthNames[m - 1] || fileMatch[1]} ${y}`, periodEndDate: endDate, taxableYear: y };
  }

  if (rawYear && rawMonth && /^\d{4}$/.test(rawYear)) {
    const y = Number(rawYear);
    const m = Number(rawMonth.replace(/\D/g, ''));
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (m >= 1 && m <= 12) {
      return {
        returnPeriod: `${monthNames[m - 1]} ${y}`,
        periodEndDate: `${y}-${String(m).padStart(2, '0')}-28`,
        taxableYear: y,
      };
    }
  }

  const yr = new Date().getFullYear();
  return { returnPeriod: `FY ${yr}`, periodEndDate: `${yr}-12-31`, taxableYear: yr };
}

function inferFormCode(filename: string, tags: Map<string, string>): string {
  const fromTag = pickTag(tags, ['formCode', 'frmCode', 'txtFormCode', 'birForm', 'formType', 'form']);
  if (fromTag) return normalizeFormCode(fromTag);

  const fnMatch = /(1701Q|1701A|1701|1702-?RT|1702Q|2551Q|2550Q|0619-?E|1601-?EQ|1601-?C|1604-?E|1604-?C|0605)/i.exec(filename);
  if (fnMatch) return normalizeFormCode(fnMatch[1]);

  return '';
}

function isTruthyFlag(val: string): boolean {
  const lower = val.trim().toLowerCase();
  return lower === 'true' || lower === 'yes' || lower === '1' || lower === 'y' || lower === 'confirmed' || lower === 'filed' || lower === 'submitted';
}

function isExplicitlyDraftOrUnfiled(val: string): boolean {
  const lower = val.trim().toLowerCase();
  return (
    lower === 'draft' ||
    lower === 'unfiled' ||
    lower === 'unsent' ||
    lower === 'saved' ||
    lower === 'pending' ||
    lower === 'incomplete' ||
    lower === 'false' ||
    lower === 'no' ||
    lower === '0'
  );
}

/**
 * Parses an eBIRForms XML document and strictly separates FILED returns
 * from UNFILED drafts. Drafts are returned with `isFiled: false` and excluded
 * from all displayed returns, totals, and reports.
 */
export function parseEbirXml(
  xmlContent: string,
  sourceFile: string,
  sourcePath: string,
  fileHash: string
): ParsedReturnResult {
  const trimmed = (xmlContent || '').trim();
  if (!trimmed.startsWith('<') || !trimmed.includes('>')) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: 'File is not a valid XML document.',
    };
  }

  // Block external entity declarations before extracting tags
  if (/<!ENTITY\s+/i.test(trimmed)) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: 'XML containing external entity declarations was rejected.',
    };
  }

  const tags = extractXmlTags(trimmed);
  if (tags.size === 0) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: 'No readable BIR XML fields found.',
    };
  }

  const formCode = inferFormCode(sourceFile, tags);
  if (!formCode) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: 'Unable to determine BIR form code.',
    };
  }

  const rawTin = pickTag(tags, ['tin', 'txtTIN', 'txtTIN1', 'taxpayerTIN']);
  const tin = normalizeTin(rawTin);
  const rawBranch = pickTag(tags, ['branchCode', 'txtBranchCode', 'branch', 'txtBranch']);
  const branchCode = rawBranch ? rawBranch.replace(/\D/g, '').padStart(5, '0').slice(0, 5) : '00000';
  const taxpayerName = pickTag(tags, ['taxpayerName', 'txtTaxpayerName', 'registeredName', 'name']);

  // Strict filed vs unfiled check
  const filingStatusRaw = pickTag(tags, ['filingStatus', 'status', 'submissionStatus', 'txtStatus']);
  const confirmNo = pickTag(tags, [
    'confirmationNumber',
    'confirmNo',
    'txtConfirmNo',
    'emailConfirmationNo',
    'referenceNo',
    'efpsRefNo',
    'filingReference',
  ]);
  const emailConfirmedRaw = pickTag(tags, ['emailConfirmed', 'isEmailConfirmed', 'isFiled', 'submitted', 'filed']);
  const dateFiledRaw = pickTag(tags, ['dateFiled', 'txtDateFiled', 'filingDate', 'dateSubmitted', 'submittedAt']);
  const dateFiled = parseIsoDate(dateFiledRaw);

  const periodInfo = derivePeriodFromFilenameOrTags(sourceFile, tags, formCode);

  const explicitlyUnfiled =
    (filingStatusRaw && isExplicitlyDraftOrUnfiled(filingStatusRaw)) ||
    (emailConfirmedRaw && isExplicitlyDraftOrUnfiled(emailConfirmedRaw));

  const hasProofOfFiling =
    confirmNo.length >= 4 ||
    Boolean(dateFiled) ||
    (filingStatusRaw && isTruthyFlag(filingStatusRaw)) ||
    (emailConfirmedRaw && isTruthyFlag(emailConfirmedRaw));

  if (explicitlyUnfiled || !hasProofOfFiling) {
    return {
      isValidXml: true,
      isFiled: false,
      rawFormCode: formCode,
      rawPeriod: periodInfo.returnPeriod,
      rawTin: tin,
      exclusionReason: explicitlyUnfiled
        ? `Marked as ${filingStatusRaw || 'unfiled draft'} — excluded from filed returns.`
        : 'No filing confirmation number, filing date, or submitted status found — excluded as unfiled draft.',
    };
  }

  const grossSales = parseMoney(
    pickTag(tags, ['grossSales', 'txtGrossSales', 'sales', 'totalSales', 'grossReceipts', 'txtTotalSales'])
  );
  const taxableIncome = parseMoney(
    pickTag(tags, ['taxableIncome', 'txtTaxableIncome', 'netTaxableIncome', 'taxBase', 'txtTaxBase'])
  );
  const taxDue = parseMoney(
    pickTag(tags, ['taxDue', 'txtTaxDue', 'incomeTaxDue', 'totalTaxDue', 'percentageTaxDue', 'vatPayable'])
  );
  const taxCredits = parseMoney(
    pickTag(tags, ['taxCredits', 'txtTaxCredits', 'totalTaxCredits', 'creditableTax', 'totalPayments'])
  );
  const penalties = parseMoney(
    pickTag(tags, ['penalties', 'txtPenalties', 'totalPenalties', 'surchargeAndInterest'])
  );
  const amountPayableRaw = pickTag(tags, [
    'totalAmountPayable',
    'txtTotalAmountPayable',
    'amountPayable',
    'netTaxPayable',
    'txtNetTaxPayable',
    'payable',
  ]);
  const amountPayable = amountPayableRaw
    ? parseMoney(amountPayableRaw)
    : Math.max(0, Math.round((taxDue - taxCredits + penalties) * 100) / 100);

  const amountPaidRaw = pickTag(tags, ['amountPaid', 'txtAmountPaid', 'paidAmount', 'totalPaid']);
  const amountPaid = amountPaidRaw ? parseMoney(amountPaidRaw) : amountPayable;

  const formVersion = pickTag(tags, ['formVersion', 'version', 'eBirVersion', 'packageVersion']) || 'v7.9';
  const notes = pickTag(tags, ['notes', 'remarks', 'txtRemarks']);

  return {
    isValidXml: true,
    isFiled: true,
    rawFormCode: formCode,
    rawPeriod: periodInfo.returnPeriod,
    rawTin: tin,
    record: {
      sourceFile,
      sourcePath,
      sourceType: 'ebirforms_xml',
      fileHash,
      formCode,
      formVersion,
      tin: formatTin(tin),
      branchCode,
      taxpayerName: taxpayerName || 'Unknown Taxpayer',
      returnPeriod: periodInfo.returnPeriod,
      periodEndDate: periodInfo.periodEndDate,
      taxableYear: periodInfo.taxableYear,
      dateFiled: dateFiled || periodInfo.periodEndDate,
      confirmationNumber: confirmNo || `XML-${fileHash.slice(0, 10).toUpperCase()}`,
      grossSales,
      taxableIncome,
      taxDue,
      taxCredits,
      penalties,
      amountPayable,
      amountPaid,
      filingStatus: 'FILED',
      notes,
    },
  };
}

/**
 * RFC-4180 CSV cell escaping with formula-injection neutralization
 * so spreadsheet exports cannot execute leading =, +, -, @, \t, \r expressions.
 */
export function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
