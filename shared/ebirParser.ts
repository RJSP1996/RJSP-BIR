/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { extractFormRevision, formatTin, normalizeFormCode, normalizeTin } from './birForms.ts';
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
    if (key === 'div') {
      const eq = value.indexOf('=');
      if (eq > 0) {
        const divRawKey = value.slice(0, eq).trim();
        let divRawVal = value.slice(eq + 1);
        const trailing = `${divRawKey}=`;
        if (divRawVal.endsWith(trailing)) {
          divRawVal = divRawVal.slice(0, divRawVal.length - trailing.length);
        }
        try {
          divRawVal = decodeURIComponent(divRawVal);
        } catch {
          // Keep raw value if not valid percent-encoding
        }
        if (divRawKey.includes(':') && !tags.has('__ebirformprefix')) {
          const prefix = divRawKey.split(':')[0].replace(/^frm/i, '').trim();
          if (/^\d{4}/.test(prefix)) {
            tags.set('__ebirformprefix', prefix);
          }
        }
        const strippedKey = (divRawKey.includes(':') ? divRawKey.split(':').pop()! : divRawKey).toLowerCase();
        const cleanedDivVal = divRawVal.trim();
        if (strippedKey && (!tags.has(strippedKey) || (cleanedDivVal !== '' && tags.get(strippedKey) === ''))) {
          tags.set(strippedKey, cleanedDivVal);
        }
      }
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

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function daysInMonth(year: number, month1Based: number): string {
  const last = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  return String(last).padStart(2, '0');
}

function isQuarterlyFormCode(formCode: string): boolean {
  return (
    formCode.endsWith('Q') ||
    formCode === '1601-EQ' ||
    formCode === '1601-FQ'
  );
}

function isAnnualFormCode(formCode: string): boolean {
  return (
    formCode === '1701A' ||
    formCode === '1701' ||
    formCode === '1700' ||
    formCode === '1702-RT' ||
    formCode === '1702-EX' ||
    formCode === '1702-MX' ||
    formCode.startsWith('1604')
  );
}

function extractPeriodSegmentFromFilename(filename: string): { token: string; amendmentVersion: string } {
  // Strip extension and trailing #email# stamp (e.g. "#kilinojohny1979@gmail.com#.xml")
  const base = filename
    .replace(/\.(xml|ebir)$/i, '')
    .replace(/#[^#]*#?$/i, '')
    .trim();

  // Strip leading 9-to-14-digit TIN prefix + form code + optional revision (e.g. "00403264900000-1600PTv2018-")
  const parts = base.split('-').filter(Boolean);
  let candidate = parts.length >= 2 ? parts[parts.length - 1] : base;
  // Guard: if candidate itself happens to match a form revision token like "1600PTv2018", ignore it
  if (/^\d{4}(?:[A-Z-]{0,4})(?:v20\d{2})?$/i.test(candidate) && parts.length === 2) {
    candidate = '';
  }

  let amendmentVersion = '';
  const amendMatch = /(V\d+)$/i.exec(candidate);
  if (amendMatch && !/^V20\d{2}$/i.test(amendMatch[1])) {
    amendmentVersion = amendMatch[1].toUpperCase();
    candidate = candidate.slice(0, candidate.length - amendMatch[1].length);
  }

  return { token: candidate, amendmentVersion };
}

function derivePeriodFromFilenameOrTags(
  filename: string,
  tags: Map<string, string>,
  formCode: string
): { returnPeriod: string; periodEndDate: string; taxableYear: number; amendmentVersion: string } {
  const { token: filePeriodToken, amendmentVersion } = extractPeriodSegmentFromFilename(filename);

  const rawPeriod = pickTag(tags, [
    'returnPeriod',
    'txtReturnPeriod',
    'rtnPeriod',
    'taxablePeriod',
    'period',
    'frmPeriod',
    'txtForPeriod',
  ]);
  const rawYear = pickTag(tags, ['taxableYear', 'txtYear', 'txtYearEndedYear', 'year', 'yr']);
  const rawQuarter = pickTag(tags, ['quarter', 'txtQuarter', 'qtr', 'radQuarter', 'optQuarter', 'optQtr']);
  const rawMonth = pickTag(tags, ['month', 'txtMonth', 'txtForMonth', 'txtYearEndedMonth', 'mo']);

  const parsedEnd = parseIsoDate(rawPeriod);

  // 1. Explicit year + quarter tags
  if (rawYear && rawQuarter && /^\d{4}$/.test(rawYear)) {
    const y = Number(rawYear);
    const qNum = Number(rawQuarter.replace(/\D/g, ''));
    if (qNum >= 1 && qNum <= 4) {
      const endMonths: Record<number, string> = { 1: '03-31', 2: '06-30', 3: '09-30', 4: '12-31' };
      return {
        returnPeriod: `Q${qNum} ${y}`,
        periodEndDate: parsedEnd || `${y}-${endMonths[qNum]}`,
        taxableYear: y,
        amendmentVersion,
      };
    }
  }

  // 2. Explicit full date returnPeriod tag
  if (parsedEnd) {
    const [yStr, mStr] = parsedEnd.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (isQuarterlyFormCode(formCode)) {
      const q = Math.ceil(m / 3);
      return { returnPeriod: `Q${q} ${y}`, periodEndDate: parsedEnd, taxableYear: y, amendmentVersion };
    }
    if (isAnnualFormCode(formCode)) {
      return { returnPeriod: `FY ${y}`, periodEndDate: parsedEnd, taxableYear: y, amendmentVersion };
    }
    return {
      returnPeriod: `${MONTH_NAMES[m - 1] || mStr} ${y}`,
      periodEndDate: parsedEnd,
      taxableYear: y,
      amendmentVersion,
    };
  }

  // 3. Explicit MM/YYYY or YYYY-MM returnPeriod tag
  const mmYyyyTag = /^(\d{1,2})[-/](20\d{2})$/.exec(rawPeriod);
  if (mmYyyyTag) {
    const m = Number(mmYyyyTag[1]);
    const y = Number(mmYyyyTag[2]);
    if (m >= 1 && m <= 12) {
      const endDate = `${y}-${String(m).padStart(2, '0')}-${daysInMonth(y, m)}`;
      if (isQuarterlyFormCode(formCode)) {
        return { returnPeriod: `Q${Math.ceil(m / 3)} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
      }
      if (isAnnualFormCode(formCode)) {
        return { returnPeriod: `FY ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
      }
      return { returnPeriod: `${MONTH_NAMES[m - 1]} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
    }
  }

  // 4. Explicit Year + Month tags
  if (rawYear && rawMonth && /^\d{4}$/.test(rawYear)) {
    const y = Number(rawYear);
    const m = Number(rawMonth.replace(/\D/g, ''));
    if (m >= 1 && m <= 12) {
      const endDate = `${y}-${String(m).padStart(2, '0')}-${daysInMonth(y, m)}`;
      if (isQuarterlyFormCode(formCode)) {
        return { returnPeriod: `Q${Math.ceil(m / 3)} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
      }
      if (isAnnualFormCode(formCode)) {
        return { returnPeriod: `FY ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
      }
      return { returnPeriod: `${MONTH_NAMES[m - 1]} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
    }
  }

  if (rawPeriod) {
    const yearMatch = /(20\d{2})/.exec(rawPeriod);
    const y = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
    return { returnPeriod: rawPeriod, periodEndDate: `${y}-12-31`, taxableYear: y, amendmentVersion };
  }

  // 5. Real eBIRForms filename period token (never touches form version like v2018):
  // 5a. Quarterly "2026Q3" or fiscal-end+year+quarter "122026Q3"
  const qtrFileMatch = /^(?:(0[1-9]|1[0-2]))?(20\d{2})Q([1-4])$/i.exec(filePeriodToken);
  if (qtrFileMatch) {
    const y = Number(qtrFileMatch[2]);
    const q = Number(qtrFileMatch[3]);
    const endMonths: Record<number, string> = { 1: '03-31', 2: '06-30', 3: '09-30', 4: '12-31' };
    return {
      returnPeriod: `Q${q} ${y}`,
      periodEndDate: `${y}-${endMonths[q]}`,
      taxableYear: y,
      amendmentVersion,
    };
  }

  // 5b. Full date MMDDYYYY (e.g. "03312026")
  const fullDateMatch = /^(0[1-9]|1[0-2])([0-2]\d|3[01])(20\d{2})$/.exec(filePeriodToken);
  if (fullDateMatch) {
    const m = Number(fullDateMatch[1]);
    const d = Number(fullDateMatch[2]);
    const y = Number(fullDateMatch[3]);
    const endDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (isQuarterlyFormCode(formCode)) {
      return { returnPeriod: `Q${Math.ceil(m / 3)} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
    }
    if (isAnnualFormCode(formCode)) {
      return { returnPeriod: `FY ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
    }
    return {
      returnPeriod: `${MONTH_NAMES[m - 1] || fullDateMatch[1]} ${y}`,
      periodEndDate: endDate,
      taxableYear: y,
      amendmentVersion,
    };
  }

  // 5c. Monthly / year-end MMYYYY (e.g. "052026" for 1600PTv2018-052026, "082026" for 0619E-082026)
  const monthYearMatch = /^(0[1-9]|1[0-2])(20\d{2})$/.exec(filePeriodToken);
  if (monthYearMatch) {
    const m = Number(monthYearMatch[1]);
    const y = Number(monthYearMatch[2]);
    const endDate = `${y}-${String(m).padStart(2, '0')}-${daysInMonth(y, m)}`;
    if (isQuarterlyFormCode(formCode)) {
      return { returnPeriod: `Q${Math.ceil(m / 3)} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
    }
    if (isAnnualFormCode(formCode)) {
      return { returnPeriod: `FY ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
    }
    return {
      returnPeriod: `${MONTH_NAMES[m - 1] || monthYearMatch[1]} ${y}`,
      periodEndDate: endDate,
      taxableYear: y,
      amendmentVersion,
    };
  }

  // 5d. Annual YYYY (e.g. "2025")
  const annualFileMatch = /^(20\d{2})$/.exec(filePeriodToken);
  if (annualFileMatch) {
    const y = Number(annualFileMatch[1]);
    return { returnPeriod: `FY ${y}`, periodEndDate: `${y}-12-31`, taxableYear: y, amendmentVersion };
  }

  // Legacy fallback for custom filenames containing MMDDYYYY anywhere
  const legacyFileMatch = /(\d{2})(\d{2})(20\d{2})/.exec(filename.replace(/v20\d{2}/gi, ''));
  if (legacyFileMatch) {
    const m = Number(legacyFileMatch[1]);
    const d = Number(legacyFileMatch[2]);
    const y = Number(legacyFileMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const endDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (isQuarterlyFormCode(formCode)) {
        return { returnPeriod: `Q${Math.ceil(m / 3)} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
      }
      if (isAnnualFormCode(formCode)) {
        return { returnPeriod: `FY ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
      }
      return {
        returnPeriod: `${MONTH_NAMES[m - 1] || legacyFileMatch[1]} ${y}`,
        periodEndDate: endDate,
        taxableYear: y,
        amendmentVersion,
      };
    }
  }

  const yr = new Date().getFullYear();
  return { returnPeriod: `FY ${yr}`, periodEndDate: `${yr}-12-31`, taxableYear: yr, amendmentVersion };
}

function inferFormCodeAndRevision(
  filename: string,
  tags: Map<string, string>
): { formCode: string; formRevision: string } {
  const fromTag = pickTag(tags, ['formCode', 'frmCode', 'txtFormCode', 'birForm', 'formType', 'form']);
  if (fromTag) {
    return {
      formCode: normalizeFormCode(fromTag),
      formRevision: extractFormRevision(fromTag),
    };
  }

  const fnMatch =
    /(1701Qv20\d{2}|1701Av20\d{2}|1701v20\d{2}|1700v20\d{2}|1702-?RTv20\d{2}|1702-?EXv20\d{2}|1702-?MXv20\d{2}|1702Qv20\d{2}|2551Qv20\d{2}|2550Qv20\d{2}|2550Mv20\d{2}|0619-?Ev20\d{2}|0619-?Fv20\d{2}|1601-?EQv20\d{2}|1601-?FQv20\d{2}|1601-?Cv20\d{2}|1600-?PTv20\d{2}|1600-?VTv20\d{2}|1604-?Ev20\d{2}|1604-?Cv20\d{2}|0605v20\d{2}|1701Q|1701A|1701|1700|1702-?RT|1702-?EX|1702-?MX|1702Q|2551Q|2550Q|2550M|0619-?E|0619-?F|1601-?EQ|1601-?FQ|1601-?C|1600-?PT|1600-?VT|1604-?E|1604-?C|0605)/i.exec(
      filename
    );
  if (fnMatch) {
    return {
      formCode: normalizeFormCode(fnMatch[1]),
      formRevision: extractFormRevision(fnMatch[1]),
    };
  }

  const fromPrefix = pickTag(tags, ['__ebirformprefix']);
  if (fromPrefix) {
    return {
      formCode: normalizeFormCode(fromPrefix),
      formRevision: extractFormRevision(fromPrefix),
    };
  }

  return { formCode: '', formRevision: '' };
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
  fileHash: string,
  fallbackDate?: string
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

  const { formCode, formRevision } = inferFormCodeAndRevision(sourceFile, tags);
  if (!formCode) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: 'Unable to determine BIR form code.',
    };
  }

  const fnTinMatch = /^(\d{9})(\d{5})?-/.exec(sourceFile.trim());
  let rawTin = pickTag(tags, ['tin', 'txtTIN', 'taxpayerTIN']);
  let tin = normalizeTin(rawTin);
  if (tin.length !== 9) {
    const t1 = pickTag(tags, ['txtTIN1', 'tin1', 'confirmtin1']).replace(/\D/g, '');
    const t2 = pickTag(tags, ['txtTIN2', 'tin2', 'confirmtin2']).replace(/\D/g, '');
    const t3 = pickTag(tags, ['txtTIN3', 'tin3', 'confirmtin3']).replace(/\D/g, '');
    const combined = `${t1}${t2}${t3}`;
    if (combined.length >= 9) {
      rawTin = combined;
      tin = normalizeTin(combined);
    } else if (fnTinMatch?.[1]) {
      rawTin = fnTinMatch[1];
      tin = normalizeTin(fnTinMatch[1]);
    }
  }
  const rawBranch =
    pickTag(tags, ['branchCode', 'txtBranchCode', 'branch', 'txtBranch', 'tin4', 'txtTIN4', 'confirmtin4']) ||
    fnTinMatch?.[2] ||
    '';
  const branchCode = rawBranch ? rawBranch.replace(/\D/g, '').padStart(5, '0').slice(0, 5) : '00000';
  const taxpayerName = pickTag(tags, ['taxpayerName', 'txtTaxpayerName', 'txtTPName', 'registeredName', 'name', 'fn']);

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

  const isInRdoCopyFolder = /(?:^|[\\/])IAF_RDO_Copy(?:[\\/]|$)/i.test(sourcePath);
  const hasEmailSubmissionStamp = /#[^#@\s]+@[^#\s]+\.[^#\s]+#/i.test(sourceFile);

  const explicitlyUnfiled =
    (filingStatusRaw && isExplicitlyDraftOrUnfiled(filingStatusRaw)) ||
    (emailConfirmedRaw && isExplicitlyDraftOrUnfiled(emailConfirmedRaw));

  const hasProofOfFiling =
    confirmNo.length >= 4 ||
    Boolean(dateFiled) ||
    (filingStatusRaw && isTruthyFlag(filingStatusRaw)) ||
    (emailConfirmedRaw && isTruthyFlag(emailConfirmedRaw)) ||
    isInRdoCopyFolder ||
    hasEmailSubmissionStamp;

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
    pickTag(tags, ['grossSales', 'txtGrossSales', 'sales', 'totalSales', 'txtTotalSales', 'grossReceipts'])
  );
  const taxableIncome = parseMoney(
    pickTag(tags, ['taxableIncome', 'txtTaxableIncome', 'netTaxableIncome', 'taxBase', 'txtTaxBase', 'txtTotalIncome'])
  );
  const taxDue = parseMoney(
    pickTag(tags, [
      'taxDue',
      'txtTaxDue',
      'incomeTaxDue',
      'totalTaxDue',
      'txtTotalTaxDue',
      'percentageTaxDue',
      'vatPayable',
      'txtTotalTaxRequired',
      'txtTotalTaxesWithheld',
      'txtTaxWithheld',
      'txtRemittance',
    ])
  );
  const taxCredits = parseMoney(
    pickTag(tags, ['taxCredits', 'txtTaxCredits', 'totalTaxCredits', 'txtTotalTaxCredits', 'creditableTax', 'totalPayments', 'txtLessCredits'])
  );
  let penalties = parseMoney(
    pickTag(tags, ['penalties', 'txtPenalties', 'totalPenalties', 'txtTotalPenalties', 'surchargeAndInterest'])
  );
  if (penalties === 0) {
    const surcharge = parseMoney(pickTag(tags, ['txtSurcharge', 'surcharge']));
    const interest = parseMoney(pickTag(tags, ['txtInterest', 'interest']));
    const compromise = parseMoney(pickTag(tags, ['txtCompromise', 'compromise']));
    penalties = Math.round((surcharge + interest + compromise) * 100) / 100;
  }

  const amountPayableRaw = pickTag(tags, [
    'totalAmountPayable',
    'txtTotalAmountPayable',
    'amountPayable',
    'netTaxPayable',
    'txtNetTaxPayable',
    'txtNetAmountPayable',
    'txtTaxPayable',
    'payable',
  ]);
  const amountPayable = amountPayableRaw
    ? parseMoney(amountPayableRaw)
    : Math.max(0, Math.round((taxDue - taxCredits + penalties) * 100) / 100);

  const amountPaidRaw = pickTag(tags, ['amountPaid', 'txtAmountPaid', 'txtTaxPaid', 'paidAmount', 'totalPaid']);
  const amountPaid = amountPaidRaw ? parseMoney(amountPaidRaw) : amountPayable;

  const formVersion =
    pickTag(tags, ['formVersion', 'version', 'eBirVersion', 'packageVersion']) ||
    formRevision ||
    'v7.9';
  const rawNotes = pickTag(tags, ['notes', 'remarks', 'txtRemarks']);
  const notes =
    rawNotes ||
    (periodInfo.amendmentVersion ? `Amended return (${periodInfo.amendmentVersion})` : '');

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
      dateFiled: dateFiled || fallbackDate || periodInfo.periodEndDate,
      confirmationNumber:
        confirmNo || `${isInRdoCopyFolder || hasEmailSubmissionStamp ? 'IAF' : 'XML'}-${fileHash.slice(0, 10).toUpperCase()}`,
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
