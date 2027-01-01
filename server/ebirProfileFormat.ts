/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Real auto-scanner, format adapter, parser, serializer, and safe updater for
 * eBIRForms taxpayer profile files (XML single/shared, JSON, INI/key-value, delimited).
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  formatEbirTaxpayerName,
  formatTin,
  normalizeEbirIndividualName,
  normalizeTin,
  parseEbirTaxpayerName,
} from '../shared/birForms.ts';
import type {
  DetectedEbirProfileFormat,
  EbirProfileFieldKey,
  ParsedEbirProfileRecord,
  TaxpayerProfile,
} from '../shared/types.ts';

const MAX_SCAN_DEPTH = 3;
const MAX_SCAN_FILES = 1500;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const PROFILE_DIR_NAMES = new Set(['profile', 'profiles', 'taxpayer', 'taxpayers']);
const PROFILE_EXTENSIONS = new Set(['.xml', '.ebir', '.json', '.cfg', '.ini', '.properties', '.csv', '.tsv', '.dat', '.txt']);

const FIELD_KEY_PATTERNS: [EbirProfileFieldKey, RegExp][] = [
  ['tin', /^(?:txt)?(?:tp)?tin(?:_?no|_?num|_?number)?$/i],
  ['branchCode', /^(?:txt)?(?:branch|br)(?:_?code|_?cd)?$/i],
  ['lastName', /^(?:txt)?(?:tp|taxpayer)?(?:last_?name|l_?name|surname|family_?name)$/i],
  ['firstName', /^(?:txt)?(?:tp|taxpayer)?(?:first_?name|f_?name|given_?name)$/i],
  ['middleName', /^(?:txt)?(?:tp|taxpayer)?(?:middle_?name|m_?name|middle_?initial|mi)$/i],
  ['fullName', /^(?:txt)?(?:tp|taxpayer)?(?:full_?|reg(?:istered)?_?)?name$/i],
  ['tradeName', /^(?:txt)?(?:trade|business|bus|dba)_?name$/i],
  ['rdoCode', /^(?:txt)?rdo(?:_?code|_?cd)?$/i],
  ['lineOfBusiness', /^(?:txt)?(?:line_?of_?business|lob|business_?activity|activity)$/i],
  ['psicCode', /^(?:txt)?psic(?:_?code|_?cd)?$/i],
  ['streetAddress', /^(?:txt)?(?:street|unit|bldg|address|registered_?address|reg_?addr|addr1?)$/i],
  ['barangay', /^(?:txt)?(?:barangay|brgy)$/i],
  ['cityMunicipality', /^(?:txt)?(?:city|municipality|city_?municipality|addr2?)$/i],
  ['province', /^(?:txt)?(?:province|prov|region)$/i],
  ['zipCode', /^(?:txt)?(?:zip|zip_?code|postal|postal_?code)$/i],
  ['email', /^(?:txt)?(?:e?mail|email_?addr(?:ess)?)$/i],
  ['contactNumber', /^(?:txt)?(?:contact|contact_?no|contact_?number|tel|telephone|phone|mobile)$/i],
];

// Broader fallback matchers when exact patterns don't match
const FIELD_KEY_LOOSE_PATTERNS: [EbirProfileFieldKey, RegExp][] = [
  ['tin', /tin/i],
  ['branchCode', /branch/i],
  ['tradeName', /trade|dba/i],
  ['lastName', /last.*name|lname|surname|family.*name/i],
  ['firstName', /first.*name|fname|given.*name/i],
  ['middleName', /middle.*name|mname|middle.*init/i],
  ['fullName', /taxpayer.*name|tp.*name|full.*name|reg.*name|registered.*name|entity.*name|^name$/i],
  ['rdoCode', /rdo/i],
  ['lineOfBusiness', /line.*bus|lob|activity/i],
  ['psicCode', /psic/i],
  ['barangay', /brgy|barangay/i],
  ['cityMunicipality', /city|municip/i],
  ['province', /prov/i],
  ['zipCode', /zip|postal/i],
  ['streetAddress', /street|address|addr/i],
  ['email', /mail/i],
  ['contactNumber', /contact|phone|mobile|tel/i],
];

function matchFieldKey(rawKey: string): EbirProfileFieldKey | null {
  const cleaned = rawKey.trim().replace(/^.*:/, '');
  for (const [canonical, re] of FIELD_KEY_PATTERNS) {
    if (re.test(cleaned)) return canonical;
  }
  for (const [canonical, re] of FIELD_KEY_LOOSE_PATTERNS) {
    if (re.test(cleaned)) return canonical;
  }
  return null;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isRealFile(filePath: string): boolean {
  try {
    const stat = fs.lstatSync(filePath);
    return stat.isFile() && !stat.isSymbolicLink() && stat.size <= MAX_FILE_BYTES;
  } catch {
    return false;
  }
}

const SKIP_PROFILE_SCAN_DIRS = new Set([
  'iaf_rdo_copy',
  'saves',
  'savefile',
  'success',
  'logfile',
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
  'temp',
  'tmp',
  'install',
]);

function isProfileCandidatePath(fullPath: string): boolean {
  const parts = fullPath.split(/[\\/]/).map((p) => p.toLowerCase());
  const base = parts[parts.length - 1] ?? '';
  if (base.includes('profile') || base.includes('taxpayer')) return true;
  if (parts.slice(0, -1).some((p) => PROFILE_DIR_NAMES.has(p))) return true;
  return false;
}

function collectProfileCandidateFiles(rootDir: string, depth = 0, out: string[] = []): string[] {
  if (depth > MAX_SCAN_DEPTH || out.length >= MAX_SCAN_FILES) return out;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return out;
  }

  // Prioritize profile subdirectories and profile-named files first
  const sorted = [...entries].sort((a, b) => {
    const aPrio = PROFILE_DIR_NAMES.has(a.name.toLowerCase()) || /profile|taxpayer/i.test(a.name) ? 0 : 1;
    const bPrio = PROFILE_DIR_NAMES.has(b.name.toLowerCase()) || /profile|taxpayer/i.test(b.name) ? 0 : 1;
    return aPrio - bPrio || a.name.localeCompare(b.name);
  });

  const insideProfileDir = rootDir
    .split(/[\\/]/)
    .some((part) => PROFILE_DIR_NAMES.has(part.toLowerCase()));

  for (const entry of sorted) {
    if (out.length >= MAX_SCAN_FILES) break;
    if (entry.isSymbolicLink()) continue;
    const full = path.resolve(rootDir, entry.name);
    if (!full.startsWith(rootDir + path.sep)) continue;
    if (entry.isDirectory()) {
      const lower = entry.name.toLowerCase();
      if (SKIP_PROFILE_SCAN_DIRS.has(lower)) continue;
      collectProfileCandidateFiles(full, depth + 1, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      const allowedExt = PROFILE_EXTENSIONS.has(ext) || (insideProfileDir && ext === '');
      if (allowedExt && isProfileCandidatePath(full)) {
        out.push(full);
      }
    }
  }
  return out;
}

function detectLineEnding(content: string): '\r\n' | '\n' {
  const crlf = (content.match(/\r\n/g) ?? []).length;
  const lf = (content.match(/(?<!\r)\n/g) ?? []).length;
  return crlf > lf ? '\r\n' : '\n';
}

function detectIndent(content: string): string {
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const m = /^(\s+)<\w/.exec(line);
    if (m && m[1].length > 0 && m[1].length <= 8) return m[1];
  }
  return '  ';
}

function detectTinStyle(sampleRawTin: string): DetectedEbirProfileFormat['tinStyle'] {
  const trimmed = sampleRawTin.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 12) return 'with_branch';
  if (trimmed.includes('-')) return 'hyphenated';
  return 'compact';
}

function detectBranchStyle(sampleRawBranch: string): DetectedEbirProfileFormat['branchStyle'] {
  const digits = sampleRawBranch.trim().replace(/\D/g, '');
  if (digits.length === 3) return '3digit';
  if (digits.length >= 4) return '5digit';
  return 'none';
}

function detectFilenamePattern(
  filename: string,
  isShared: boolean
): DetectedEbirProfileFormat['filenamePattern'] {
  if (isShared) return 'shared_file';
  if (/^\d{12,14}/.test(filename)) return 'tin_branch';
  if (/^\d{3}-\d{3}-\d{3}/.test(filename)) return 'tin_hyphen';
  return 'profile_prefix';
}

export function formatTinForEbir(
  tin: string,
  branchCode: string,
  style: DetectedEbirProfileFormat['tinStyle']
): string {
  const tin9 = normalizeTin(tin);
  if (tin9.length !== 9) return tin.trim();
  const br5 = String(branchCode || '00000').replace(/\D/g, '').padStart(5, '0').slice(0, 5);
  if (style === 'with_branch') return `${tin9}${br5}`;
  if (style === 'hyphenated') return `${tin9.slice(0, 3)}-${tin9.slice(3, 6)}-${tin9.slice(6, 9)}`;
  return tin9;
}

export function formatBranchForEbir(
  branchCode: string,
  style: DetectedEbirProfileFormat['branchStyle']
): string {
  const digits = String(branchCode || '00000').replace(/\D/g, '');
  if (style === '3digit') return digits.padStart(3, '0').slice(-3);
  if (style === '5digit') return digits.padStart(5, '0').slice(0, 5);
  return digits.padStart(5, '0').slice(0, 5);
}

function getProfileFieldValue(profile: TaxpayerProfile, key: EbirProfileFieldKey, fmt: DetectedEbirProfileFormat): string {
  switch (key) {
    case 'tin':
      return formatTinForEbir(profile.tin, profile.branchCode, fmt.tinStyle);
    case 'branchCode':
      return formatBranchForEbir(profile.branchCode, fmt.branchStyle);
    case 'fullName':
      return normalizeEbirIndividualName(profile.fullName);
    case 'lastName':
      return parseEbirTaxpayerName(profile.fullName).lastName;
    case 'firstName':
      return parseEbirTaxpayerName(profile.fullName).firstName;
    case 'middleName':
      return parseEbirTaxpayerName(profile.fullName).middleName;
    case 'tradeName':
      return profile.tradeName.trim();
    case 'rdoCode':
      return profile.rdoCode.trim();
    case 'lineOfBusiness':
      return profile.lineOfBusiness.trim();
    case 'psicCode':
      return profile.psicCode.trim();
    case 'streetAddress':
      return profile.streetAddress.trim();
    case 'barangay':
      return profile.barangay.trim();
    case 'cityMunicipality':
      return profile.cityMunicipality.trim();
    case 'province':
      return profile.province.trim();
    case 'zipCode':
      return profile.zipCode.trim();
    case 'email':
      return profile.email.trim();
    case 'contactNumber':
      return profile.contactNumber.trim();
  }
}

function parseAttributes(attrText: string): Record<string, string> {
  const map: Record<string, string> = {};
  const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*["']([^"']*)["']/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(attrText)) !== null) {
    map[m[1]] = decodeXml(m[2]);
  }
  return map;
}

function parseChildTags(innerXml: string): Record<string, string> {
  const map: Record<string, string> = {};
  const tagRe = /<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?>([^<]*)<\/\1>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(innerXml)) !== null) {
    if (!(m[1] in map)) {
      map[m[1]] = decodeXml(m[2]).trim();
    }
  }
  return map;
}

function extractFieldMap(rawPairs: Record<string, string>): Partial<Record<EbirProfileFieldKey, string>> {
  const map: Partial<Record<EbirProfileFieldKey, string>> = {};
  for (const key of Object.keys(rawPairs)) {
    const canonical = matchFieldKey(key);
    if (canonical && !map[canonical]) {
      map[canonical] = key;
    }
  }
  return map;
}

function mapPairsToProfileRecord(
  sourcePath: string,
  rawPairs: Record<string, string>,
  fieldMap: Partial<Record<EbirProfileFieldKey, string>>
): ParsedEbirProfileRecord | null {
  const get = (k: EbirProfileFieldKey) => {
    const rawKey = fieldMap[k];
    return rawKey ? (rawPairs[rawKey] ?? '').trim() : '';
  };
  const rawTin = get('tin');
  const tin9 = normalizeTin(rawTin);
  const lastName = get('lastName');
  const firstName = get('firstName');
  const middleName = get('middleName');
  const composedFromParts =
    lastName || firstName || middleName
      ? formatEbirTaxpayerName({ lastName, firstName, middleName })
      : '';
  const fullName = composedFromParts || normalizeEbirIndividualName(get('fullName'));
  if (tin9.length !== 9 && !fullName) return null;

  const digits = rawTin.replace(/\D/g, '');
  const inferredBranch =
    get('branchCode') || (digits.length >= 12 ? digits.slice(9, 14).padStart(5, '0') : '00000');

  return {
    sourcePath,
    tin: tin9.length === 9 ? formatTin(tin9) : rawTin,
    branchCode: inferredBranch.replace(/\D/g, '').padStart(5, '0').slice(0, 5),
    fullName,
    tradeName: get('tradeName'),
    rdoCode: get('rdoCode'),
    lineOfBusiness: get('lineOfBusiness'),
    psicCode: get('psicCode'),
    streetAddress: get('streetAddress'),
    barangay: get('barangay'),
    cityMunicipality: get('cityMunicipality'),
    province: get('province'),
    zipCode: get('zipCode'),
    email: get('email'),
    contactNumber: get('contactNumber'),
  };
}

function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function cleanEbirDivValue(raw: string): string {
  const decoded = safeDecodeUriComponent(raw).trim();
  return decoded === '*' ? '' : decoded;
}

/**
 * Parses official BIR eBIRForms profile XML files stored in C:\eBIRForms\profile\*.xml:
 * <?xml version='1.0'?> <div>fn=PARIAN%2C%20RODOLFO%20PISTOfn=</div> <div>tin1=913tin1=</div> ...
 */
function inspectEbirDivProfileContent(
  filePath: string,
  content: string
): { format: DetectedEbirProfileFormat; profiles: ParsedEbirProfileRecord[] } | null {
  const cleaned = content.replace(/^\uFEFF/, '');
  const divRe = /<div(?:\s[^>]*)?>([\s\S]*?)<\/div>/gi;
  const pairs: Record<string, string> = {};
  const orderedKeys: string[] = [];
  let divCount = 0;
  let m: RegExpExecArray | null;

  while ((m = divRe.exec(cleaned)) !== null) {
    const inner = m[1].trim();
    const eq = inner.indexOf('=');
    if (eq <= 0) continue;
    const key = inner.slice(0, eq).trim();
    if (!/^[A-Za-z0-9_.-]+$/.test(key)) continue;
    let rawVal = inner.slice(eq + 1);
    const trailingToken = `${key}=`;
    if (rawVal.endsWith(trailingToken)) {
      rawVal = rawVal.slice(0, rawVal.length - trailingToken.length);
    }
    const val = cleanEbirDivValue(rawVal);
    pairs[key] = val;
    if (!orderedKeys.includes(key)) orderedKeys.push(key);
    divCount++;
  }

  if (divCount < 2) return null;

  const lowerPairs: Record<string, string> = {};
  for (const [k, v] of Object.entries(pairs)) {
    lowerPairs[k.toLowerCase()] = v;
  }

  const pick = (...keys: string[]): string => {
    for (const k of keys) {
      const val = lowerPairs[k.toLowerCase()];
      if (val !== undefined && val !== '') return val;
    }
    return '';
  };

  const tin1 = pick('tin1', 'confirmtin1', 'txttin1').replace(/\D/g, '');
  const tin2 = pick('tin2', 'confirmtin2', 'txttin2').replace(/\D/g, '');
  const tin3 = pick('tin3', 'confirmtin3', 'txttin3').replace(/\D/g, '');
  const combinedSplitTin = `${tin1}${tin2}${tin3}`;
  const rawTin = combinedSplitTin.length >= 9 ? combinedSplitTin : pick('tin', 'txttin', 'tptin');
  const tin9 = normalizeTin(rawTin);

  const rawBranch = pick('tin4', 'confirmtin4', 'branchcode', 'branch', 'txtbranchcode');
  const branchDigits = rawBranch.replace(/\D/g, '');
  const branchCode = (branchDigits || '00000').padStart(5, '0').slice(0, 5);

  const lastName = pick('ln', 'lname', 'lastname', 'surname');
  const firstName = pick('fname', 'firstname', 'givenname');
  const middleName = pick('mn', 'mname', 'middlename');
  const composedFromParts =
    lastName || firstName || middleName
      ? formatEbirTaxpayerName({ lastName, firstName, middleName })
      : '';
  const rawFullName = pick('fn', 'fullname', 'taxpayername', 'txttpname', 'regname', 'registeredname', 'name');
  const fullName = composedFromParts || normalizeEbirIndividualName(rawFullName);

  if (tin9.length !== 9 && !fullName) return null;

  const fieldMap: Partial<Record<EbirProfileFieldKey, string>> = {};
  if (combinedSplitTin.length >= 9 || 'tin1' in lowerPairs) {
    fieldMap.tin = 'tin1+tin2+tin3';
  } else if ('tin' in lowerPairs) {
    fieldMap.tin = 'tin';
  }
  if ('tin4' in lowerPairs) fieldMap.branchCode = 'tin4';
  if ('fn' in lowerPairs || rawFullName) fieldMap.fullName = 'fn';
  if ('tn' in lowerPairs || 'tradename' in lowerPairs) fieldMap.tradeName = 'tn';
  if ('rdo' in lowerPairs) fieldMap.rdoCode = 'rdo';
  if ('lob' in lowerPairs) fieldMap.lineOfBusiness = 'lob';
  if ('psic' in lowerPairs) fieldMap.psicCode = 'psic';
  if ('regaddr' in lowerPairs) fieldMap.streetAddress = 'regAddr';
  if ('brgy' in lowerPairs) fieldMap.barangay = 'brgy';
  if ('city' in lowerPairs) fieldMap.cityMunicipality = 'city';
  if ('prov' in lowerPairs) fieldMap.province = 'prov';
  if ('zip' in lowerPairs) fieldMap.zipCode = 'zip';
  if ('email' in lowerPairs || 'confirmemail' in lowerPairs) fieldMap.email = 'email';
  if ('telno' in lowerPairs) fieldMap.contactNumber = 'telNo';

  const declMatch = /^(<\?xml[^?]*\?>)/i.exec(cleaned.trimStart());
  const rec: ParsedEbirProfileRecord = {
    sourcePath: filePath,
    tin: tin9.length === 9 ? formatTin(tin9) : rawTin,
    branchCode,
    fullName,
    tradeName: pick('tn', 'tradename', 'businessname'),
    rdoCode: pick('rdo', 'rdocode', 'txtrdo'),
    lineOfBusiness: pick('lob', 'lineofbusiness'),
    psicCode: pick('psic', 'psiccode'),
    streetAddress: pick('regaddr', 'streetaddress', 'address', 'street'),
    barangay: pick('brgy', 'barangay'),
    cityMunicipality: pick('city', 'citymunicipality', 'municipality'),
    province: pick('prov', 'province'),
    zipCode: pick('zip', 'zipcode', 'postalcode'),
    email: pick('email', 'confirmemail', 'emailaddress'),
    contactNumber: pick('telno', 'contactnumber', 'contact', 'mobile', 'phone'),
  };

  return {
    format: {
      detected: true,
      scannedDirectory: path.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path.basename(filePath),
      format: 'ebir_div_xml',
      xmlDeclaration: declMatch ? declMatch[1] : "<?xml version='1.0'?>",
      containerTag: null,
      entryTag: 'div',
      usesAttributes: false,
      delimiter: null,
      hasHeader: false,
      lineEnding: detectLineEnding(cleaned),
      indent: '        ',
      tinStyle: 'compact',
      branchStyle: branchDigits.length === 3 ? '3digit' : '5digit',
      filenamePattern: detectFilenamePattern(path.basename(filePath), false),
      fieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: 1,
      notes: `Detected official eBIRForms profile XML (<div>key=val</div>) in ${path.basename(filePath)}.`,
    },
    profiles: [rec],
  };
}

function inspectXmlProfileContent(
  filePath: string,
  content: string
): { format: DetectedEbirProfileFormat; profiles: ParsedEbirProfileRecord[] } | null {
  // Reject external entity declarations
  if (/<!ENTITY|<!DOCTYPE/i.test(content)) return null;
  if (!content.trimStart().startsWith('<')) return null;

  const declMatch = /^(<\?xml[^?]*\?>)/i.exec(content.trimStart());
  const xmlDeclaration = declMatch ? declMatch[1] : null;
  const body = content.replace(/<\?xml[^?]*\?>/i, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  const rootMatch = /^<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?>([\s\S]*)<\/\1>\s*$/.exec(body);
  if (!rootMatch) return null;

  const rootTag = rootMatch[1];
  const rootInner = rootMatch[2];
  const lineEnding = detectLineEnding(content);
  const indent = detectIndent(content);

  // Check for repeated child blocks (shared multi-profile registry)
  const blockCounts = new Map<string, number>();
  const childBlockRe = /<([A-Za-z_][\w:.-]*)(\s[^>]*)?>([\s\S]*?)<\/\1>|<([A-Za-z_][\w:.-]*)(\s[^>/]*?)\/>/g;
  const blocks: { tag: string; attrs: string; inner: string }[] = [];
  let bm: RegExpExecArray | null;
  while ((bm = childBlockRe.exec(rootInner)) !== null) {
    const tag = bm[1] ?? bm[4];
    const attrs = bm[2] ?? bm[5] ?? '';
    const inner = bm[3] ?? '';
    blocks.push({ tag, attrs, inner });
    blockCounts.set(tag, (blockCounts.get(tag) ?? 0) + 1);
  }

  // Pick the repeated tag that contains taxpayer TIN fields (shared registry)
  let sharedTag: string | null = null;
  for (const [tag, count] of blockCounts.entries()) {
    if (count < 1) continue;
    const tagBlocks = blocks.filter((b) => b.tag === tag);
    const hasTin = tagBlocks.some((b) => {
      const pairs = { ...parseAttributes(b.attrs), ...parseChildTags(b.inner) };
      return Boolean(extractFieldMap(pairs).tin);
    });
    if (hasTin && (count >= 2 || /profile|taxpayer|record|item|row/i.test(tag))) {
      sharedTag = tag;
      break;
    }
  }

  if (sharedTag) {
    const tagBlocks = blocks.filter((b) => b.tag === sharedTag);
    const mergedFieldMap: Partial<Record<EbirProfileFieldKey, string>> = {};
    const profiles: ParsedEbirProfileRecord[] = [];
    let usesAttributes = false;
    let sampleTin = '';
    let sampleBranch = '';

    for (const b of tagBlocks) {
      const attrPairs = parseAttributes(b.attrs);
      const childPairs = parseChildTags(b.inner);
      if (Object.keys(childPairs).length === 0 && Object.keys(attrPairs).length > 0) {
        usesAttributes = true;
      }
      const pairs = { ...attrPairs, ...childPairs };
      const fm = extractFieldMap(pairs);
      for (const [k, v] of Object.entries(fm)) {
        if (!mergedFieldMap[k as EbirProfileFieldKey] && v) {
          mergedFieldMap[k as EbirProfileFieldKey] = v;
        }
      }
      if (!sampleTin && fm.tin && pairs[fm.tin]) sampleTin = pairs[fm.tin];
      if (!sampleBranch && fm.branchCode && pairs[fm.branchCode]) sampleBranch = pairs[fm.branchCode];
      const rec = mapPairsToProfileRecord(filePath, pairs, fm);
      if (rec) profiles.push(rec);
    }

    if (!mergedFieldMap.tin) return null;

    return {
      format: {
        detected: true,
        scannedDirectory: path.dirname(filePath),
        sourcePath: filePath,
        sourceFilename: path.basename(filePath),
        format: 'xml_shared',
        xmlDeclaration,
        containerTag: rootTag,
        entryTag: sharedTag,
        usesAttributes,
        delimiter: null,
        hasHeader: false,
        lineEnding,
        indent,
        tinStyle: detectTinStyle(sampleTin),
        branchStyle: detectBranchStyle(sampleBranch),
        filenamePattern: 'shared_file',
        fieldMap: mergedFieldMap,
        sampleFilesScanned: 1,
        sampleProfilesFound: profiles.length,
        notes: `Detected shared XML profile registry (<${rootTag}> / <${sharedTag}>) in ${path.basename(filePath)}.`,
      },
      profiles,
    };
  }

  // Otherwise treat as single-taxpayer XML profile file
  const attrPairs = parseAttributes(rootMatch[0].slice(0, rootMatch[0].indexOf('>') + 1));
  const childPairs = parseChildTags(rootInner);
  const usesAttributes = Object.keys(childPairs).length === 0 && Object.keys(attrPairs).length > 0;
  const pairs = { ...attrPairs, ...childPairs };
  const fieldMap = extractFieldMap(pairs);
  if (!fieldMap.tin) return null;

  const rec = mapPairsToProfileRecord(filePath, pairs, fieldMap);
  const sampleTin = fieldMap.tin ? pairs[fieldMap.tin] ?? '' : '';
  const sampleBranch = fieldMap.branchCode ? pairs[fieldMap.branchCode] ?? '' : '';

  return {
    format: {
      detected: true,
      scannedDirectory: path.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path.basename(filePath),
      format: 'xml_single',
      xmlDeclaration,
      containerTag: rootTag,
      entryTag: rootTag,
      usesAttributes,
      delimiter: null,
      hasHeader: false,
      lineEnding,
      indent,
      tinStyle: detectTinStyle(sampleTin),
      branchStyle: detectBranchStyle(sampleBranch),
      filenamePattern: detectFilenamePattern(path.basename(filePath), false),
      fieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: rec ? 1 : 0,
      notes: `Detected single-taxpayer XML profile format (<${rootTag}>) in ${path.basename(filePath)}.`,
    },
    profiles: rec ? [rec] : [],
  };
}

function inspectJsonProfileContent(
  filePath: string,
  content: string
): { format: DetectedEbirProfileFormat; profiles: ParsedEbirProfileRecord[] } | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { profiles?: unknown[] }).profiles)
      ? (parsed as { profiles: unknown[] }).profiles
      : [parsed];

  const mergedFieldMap: Partial<Record<EbirProfileFieldKey, string>> = {};
  const profiles: ParsedEbirProfileRecord[] = [];
  let sampleTin = '';
  let sampleBranch = '';

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const pairs: Record<string, string> = {};
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      if (typeof v === 'string' || typeof v === 'number') {
        pairs[k] = String(v);
      }
    }
    const fm = extractFieldMap(pairs);
    if (!fm.tin) continue;
    for (const [k, v] of Object.entries(fm)) {
      if (!mergedFieldMap[k as EbirProfileFieldKey] && v) {
        mergedFieldMap[k as EbirProfileFieldKey] = v;
      }
    }
    if (!sampleTin && fm.tin && pairs[fm.tin]) sampleTin = pairs[fm.tin];
    if (!sampleBranch && fm.branchCode && pairs[fm.branchCode]) sampleBranch = pairs[fm.branchCode];
    const rec = mapPairsToProfileRecord(filePath, pairs, fm);
    if (rec) profiles.push(rec);
  }

  if (!mergedFieldMap.tin) return null;

  return {
    format: {
      detected: true,
      scannedDirectory: path.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path.basename(filePath),
      format: 'json',
      xmlDeclaration: null,
      containerTag: null,
      entryTag: null,
      usesAttributes: false,
      delimiter: null,
      hasHeader: false,
      lineEnding: detectLineEnding(content),
      indent: '  ',
      tinStyle: detectTinStyle(sampleTin),
      branchStyle: detectBranchStyle(sampleBranch),
      filenamePattern: Array.isArray(parsed) ? 'shared_file' : detectFilenamePattern(path.basename(filePath), false),
      fieldMap: mergedFieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: profiles.length,
      notes: `Detected JSON profile format in ${path.basename(filePath)}.`,
    },
    profiles,
  };
}

function inspectKeyValueContent(
  filePath: string,
  content: string
): { format: DetectedEbirProfileFormat; profiles: ParsedEbirProfileRecord[] } | null {
  const lines = content.split(/\r?\n/);
  const pairs: Record<string, string> = {};
  let eqCount = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';') || trimmed.startsWith('[')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      pairs[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
      eqCount++;
    }
  }
  if (eqCount < 2) return null;
  const fieldMap = extractFieldMap(pairs);
  if (!fieldMap.tin) return null;
  const rec = mapPairsToProfileRecord(filePath, pairs, fieldMap);
  const sampleTin = fieldMap.tin ? pairs[fieldMap.tin] ?? '' : '';
  const sampleBranch = fieldMap.branchCode ? pairs[fieldMap.branchCode] ?? '' : '';

  return {
    format: {
      detected: true,
      scannedDirectory: path.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path.basename(filePath),
      format: 'key_value',
      xmlDeclaration: null,
      containerTag: null,
      entryTag: null,
      usesAttributes: false,
      delimiter: '=',
      hasHeader: false,
      lineEnding: detectLineEnding(content),
      indent: '',
      tinStyle: detectTinStyle(sampleTin),
      branchStyle: detectBranchStyle(sampleBranch),
      filenamePattern: detectFilenamePattern(path.basename(filePath), false),
      fieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: rec ? 1 : 0,
      notes: `Detected key=value profile file in ${path.basename(filePath)}.`,
    },
    profiles: rec ? [rec] : [],
  };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function inspectDelimitedContent(
  filePath: string,
  content: string
): { format: DetectedEbirProfileFormat; profiles: ParsedEbirProfileRecord[] } | null {
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;

  const headerLine = lines[0];
  const delimiters = ['|', '\t', ';', ','];
  let bestDelim: string | null = null;
  let bestCount = 0;
  for (const d of delimiters) {
    const count = headerLine.split(d).length - 1;
    if (count > bestCount) {
      bestCount = count;
      bestDelim = d;
    }
  }
  if (!bestDelim || bestCount < 1) return null;

  const headers = splitDelimitedLine(headerLine, bestDelim);
  const headerPairs: Record<string, string> = {};
  headers.forEach((h) => {
    headerPairs[h] = '';
  });
  const fieldMap = extractFieldMap(headerPairs);
  if (!fieldMap.tin) return null;

  const profiles: ParsedEbirProfileRecord[] = [];
  let sampleTin = '';
  let sampleBranch = '';
  for (const line of lines.slice(1)) {
    const cols = splitDelimitedLine(line, bestDelim);
    const pairs: Record<string, string> = {};
    headers.forEach((h, i) => {
      pairs[h] = cols[i] ?? '';
    });
    if (!sampleTin && fieldMap.tin && pairs[fieldMap.tin]) sampleTin = pairs[fieldMap.tin];
    if (!sampleBranch && fieldMap.branchCode && pairs[fieldMap.branchCode]) sampleBranch = pairs[fieldMap.branchCode];
    const rec = mapPairsToProfileRecord(filePath, pairs, fieldMap);
    if (rec) profiles.push(rec);
  }

  return {
    format: {
      detected: true,
      scannedDirectory: path.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path.basename(filePath),
      format: 'delimited',
      xmlDeclaration: null,
      containerTag: null,
      entryTag: null,
      usesAttributes: false,
      delimiter: bestDelim,
      hasHeader: true,
      lineEnding: detectLineEnding(content),
      indent: '',
      tinStyle: detectTinStyle(sampleTin),
      branchStyle: detectBranchStyle(sampleBranch),
      filenamePattern: 'shared_file',
      fieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: profiles.length,
      notes: `Detected delimited (${bestDelim === '\t' ? 'TSV' : bestDelim}) profile table in ${path.basename(filePath)}.`,
    },
    profiles,
  };
}

export function emptyDetectedFormat(scannedDirectory: string, notes: string): DetectedEbirProfileFormat {
  return {
    detected: false,
    scannedDirectory,
    sourcePath: null,
    sourceFilename: null,
    format: null,
    xmlDeclaration: null,
    containerTag: null,
    entryTag: null,
    usesAttributes: false,
    delimiter: null,
    hasHeader: false,
    lineEnding: '\r\n',
    indent: '  ',
    tinStyle: 'hyphenated',
    branchStyle: '5digit',
    filenamePattern: 'tin_branch',
    fieldMap: {},
    sampleFilesScanned: 0,
    sampleProfilesFound: 0,
    notes,
  };
}

/**
 * Scans real eBIRForms directories on disk, automatically adapts to the discovered
 * profile file format, and extracts all readable taxpayer profile records.
 */
export function scanAndAdaptEbirProfiles(directories: string[]): {
  format: DetectedEbirProfileFormat;
  profiles: ParsedEbirProfileRecord[];
} {
  const expandedInputs: string[] = [];
  for (const raw of directories) {
    const trimmed = (raw || '').trim();
    if (!trimmed || trimmed.includes('\0')) continue;
    expandedInputs.push(trimmed);
    const resolved = path.resolve(trimmed);
    const base = path.basename(resolved).toLowerCase();
    // If user configured a subfolder like C:\eBIRForms\IAF_RDO_Copy or saves, also check the root eBIRForms folder for profile/
    if (base === 'iaf_rdo_copy' || base === 'saves' || base === 'savefile' || base === 'profile' || base === 'profiles') {
      expandedInputs.push(path.dirname(resolved));
    }
  }

  // On Windows, also discover top-level C:\eBIRForms* folders (e.g. C:\eBIRForms, C:\eBIRForms7.9.6)
  if (process.platform === 'win32') {
    try {
      for (const entry of fs.readdirSync('C:\\', { withFileTypes: true })) {
        if (entry.isDirectory() && /^ebirforms/i.test(entry.name)) {
          expandedInputs.push(path.join('C:\\', entry.name));
        }
      }
    } catch {
      // Ignore inaccessible root
    }
  }

  const existingDirs = Array.from(
    new Set(
      expandedInputs
        .map((d) => path.resolve(d))
        .filter((d) => {
          try {
            return fs.existsSync(d) && fs.statSync(d).isDirectory();
          } catch {
            return false;
          }
        })
    )
  );

  if (existingDirs.length === 0) {
    return {
      format: emptyDetectedFormat(
        directories[0] || '',
        'No eBIRForms directory was found on this machine to scan for profile formats.'
      ),
      profiles: [],
    };
  }

  let bestFormat: DetectedEbirProfileFormat | null = null;
  const allProfiles: ParsedEbirProfileRecord[] = [];
  const seenTins = new Set<string>();
  const seenFiles = new Set<string>();
  let totalFilesScanned = 0;

  for (const dir of existingDirs) {
    const candidates = collectProfileCandidateFiles(dir);
    for (const filePath of candidates) {
      if (seenFiles.has(filePath)) continue;
      seenFiles.add(filePath);
      if (!isRealFile(filePath)) continue;
      totalFilesScanned++;
      let content: string;
      try {
        content = fs.readFileSync(filePath, 'utf8');
      } catch {
        continue;
      }

      const detected =
        inspectEbirDivProfileContent(filePath, content) ||
        inspectXmlProfileContent(filePath, content) ||
        inspectJsonProfileContent(filePath, content) ||
        inspectKeyValueContent(filePath, content) ||
        inspectDelimitedContent(filePath, content);

      if (!detected) continue;

      if (
        !bestFormat ||
        (detected.format.format === 'ebir_div_xml' && bestFormat.format !== 'ebir_div_xml') ||
        (detected.format.format === 'xml_shared' && bestFormat.format !== 'xml_shared' && bestFormat.format !== 'ebir_div_xml') ||
        (detected.profiles.length > bestFormat.sampleProfilesFound)
      ) {
        bestFormat = detected.format;
      }

      for (const rec of detected.profiles) {
        const key = `${normalizeTin(rec.tin)}|${rec.branchCode}`;
        if (!seenTins.has(key)) {
          seenTins.add(key);
          allProfiles.push(rec);
        }
      }
    }
  }

  if (!bestFormat) {
    return {
      format: {
        ...emptyDetectedFormat(
          existingDirs[0],
          `Scanned ${totalFilesScanned} candidate file(s) in ${existingDirs[0]}, but no recognizable eBIRForms profile format was found yet.`
        ),
        sampleFilesScanned: totalFilesScanned,
      },
      profiles: [],
    };
  }

  return {
    format: {
      ...bestFormat,
      sampleFilesScanned: totalFilesScanned,
      sampleProfilesFound: allProfiles.length,
    },
    profiles: allProfiles,
  };
}

/**
 * Builds an XML entry or full document matching the exact detected eBIRForms format.
 */
function buildAdaptedXmlEntry(profile: TaxpayerProfile, fmt: DetectedEbirProfileFormat): string {
  const tag = fmt.entryTag || 'profile';
  const eol = fmt.lineEnding;
  const ind = fmt.indent || '  ';
  const orderedKeys: EbirProfileFieldKey[] = [
    'tin',
    'branchCode',
    'fullName',
    'lastName',
    'firstName',
    'middleName',
    'tradeName',
    'rdoCode',
    'lineOfBusiness',
    'psicCode',
    'streetAddress',
    'barangay',
    'cityMunicipality',
    'province',
    'zipCode',
    'email',
    'contactNumber',
  ];

  const entries = orderedKeys
    .filter((k) => Boolean(fmt.fieldMap[k]))
    .map((k) => ({ key: fmt.fieldMap[k]!, val: getProfileFieldValue(profile, k, fmt) }));

  if (fmt.usesAttributes) {
    const attrs = entries.map((e) => `${e.key}="${escapeXml(e.val)}"`).join(' ');
    return `${ind}<${tag} ${attrs} />`;
  }

  const lines = [`${ind}<${tag}>`];
  for (const e of entries) {
    lines.push(`${ind}${ind}<${e.key}>${escapeXml(e.val)}</${e.key}>`);
  }
  lines.push(`${ind}</${tag}>`);
  return lines.join(eol);
}

/**
 * Writes or updates a taxpayer profile in the EXACT detected eBIRForms file format on disk.
 * Never creates fake formats — refuses if no real eBIRForms directory exists or format is unknown.
 */
export function writeProfileInAdaptedFormat(
  profile: TaxpayerProfile,
  fmt: DetectedEbirProfileFormat
): { ok: true; action: 'updated' | 'appended' | 'created'; path: string } | { ok: false; error: string } {
  if (!fmt.detected || !fmt.format || !fmt.sourcePath) {
    return {
      ok: false,
      error: 'No existing eBIRForms profile format was detected on disk to adapt to.',
    };
  }
  const tin9 = normalizeTin(profile.tin);
  if (tin9.length !== 9) {
    return { ok: false, error: 'A valid 9-digit TIN is required to write an eBIRForms profile file.' };
  }

  try {
    const eol = fmt.lineEnding;

    if (fmt.format === 'ebir_div_xml') {
      const targetDir = path.dirname(fmt.sourcePath);
      const br5 = formatBranchForEbir(profile.branchCode, '5digit');
      let targetPath = path.join(targetDir, `${tin9}${br5}.xml`);

      // Check if an existing eBIRForms profile XML in the folder already belongs to this TIN
      try {
        for (const fname of fs.readdirSync(targetDir)) {
          if (!fname.toLowerCase().endsWith('.xml')) continue;
          const candidate = path.join(targetDir, fname);
          if (!isRealFile(candidate)) continue;
          const raw = fs.readFileSync(candidate, 'utf8');
          const parsed = inspectEbirDivProfileContent(candidate, raw);
          if (parsed && parsed.profiles[0] && normalizeTin(parsed.profiles[0].tin) === tin9) {
            targetPath = candidate;
            break;
          }
        }
      } catch {
        // Fallback to generated filename
      }

      const exists = fs.existsSync(targetPath);
      let existingFormType = profile.requiredForms[0] || '';
      if (exists) {
        try {
          const existingRaw = fs.readFileSync(targetPath, 'utf8');
          const ftMatch = /<div>formType=([^<]*?)formType=<\/div>/i.exec(existingRaw);
          if (ftMatch && ftMatch[1]) {
            existingFormType = safeDecodeUriComponent(ftMatch[1]);
          }
        } catch {
          // Ignore read error
        }
      }

      const addrParts = [
        profile.streetAddress,
        profile.barangay,
        profile.cityMunicipality,
        profile.province,
      ]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');

      const fullName = profile.classification.startsWith('Non-Individual')
        ? profile.fullName.trim()
        : normalizeEbirIndividualName(profile.fullName);

      const kvPairs: [string, string][] = [
        ['fn', fullName],
        ['tin1', tin9.slice(0, 3)],
        ['tin2', tin9.slice(3, 6)],
        ['tin3', tin9.slice(6, 9)],
        ['tin4', br5],
        ['rdo', profile.rdoCode.trim() || '*'],
        ['lob', profile.lineOfBusiness.trim() || '*'],
        ['regAddr', addrParts || '*'],
        ['zip', profile.zipCode.trim() || '*'],
        ['telNo', profile.contactNumber.trim() || '*'],
        ['email', profile.email.trim()],
        ['confirmtin1', tin9.slice(0, 3)],
        ['confirmtin2', tin9.slice(3, 6)],
        ['confirmtin3', tin9.slice(6, 9)],
        ['confirmtin4', br5],
        ['confirmemail', profile.email.trim()],
      ];
      if (existingFormType) {
        kvPairs.push(['formType', existingFormType]);
      }

      const enc = (v: string) => (v === '*' ? '*' : encodeURIComponent(v));
      const decl = fmt.xmlDeclaration || "<?xml version='1.0'?>";
      const divs = kvPairs.map(([k, v]) => `<div>${k}=${enc(v)}${k}=</div>`).join('        ');
      const output = `${decl}        ${divs}                All Rights Reserved BIR 2014.${eol}`;
      fs.writeFileSync(targetPath, output, 'utf8');
      return { ok: true, action: exists ? 'updated' : 'created', path: targetPath };
    }

    if (fmt.format === 'xml_shared' && fmt.containerTag && fmt.entryTag) {
      const content = fs.readFileSync(fmt.sourcePath, 'utf8');
      const newBlock = buildAdaptedXmlEntry(profile, fmt);
      const entryRe = new RegExp(`<${escapeRegex(fmt.entryTag)}(?:\\s[^>]*)?(?:>[\\s\\S]*?<\\/${escapeRegex(fmt.entryTag)}>|\\/>)`, 'gi');
      let replaced = false;
      const updated = content.replace(entryRe, (block) => {
        const blockTinMatches = new RegExp(
          `(?<!\\d)${tin9.slice(0, 3)}[-\\s]?${tin9.slice(3, 6)}[-\\s]?${tin9.slice(6, 9)}(?:[-\\s]?\\d{3,5})?(?!\\d)`
        ).test(block);
        if (blockTinMatches && !replaced) {
          replaced = true;
          return newBlock.trimStart();
        }
        return block;
      });

      if (replaced) {
        fs.writeFileSync(fmt.sourcePath, updated, 'utf8');
        return { ok: true, action: 'updated', path: fmt.sourcePath };
      }

      const closeTagRe = new RegExp(`([ \\t]*<\\/${escapeRegex(fmt.containerTag)}>\\s*)$`, 'i');
      if (!closeTagRe.test(content)) {
        return { ok: false, error: 'Shared XML container closing tag could not be located safely.' };
      }
      const appended = content.replace(closeTagRe, `${newBlock}${eol}$1`);
      fs.writeFileSync(fmt.sourcePath, appended, 'utf8');
      return { ok: true, action: 'appended', path: fmt.sourcePath };
    }

    if (fmt.format === 'xml_single') {
      const targetDir = path.dirname(fmt.sourcePath);
      const tinFormatted = formatTinForEbir(profile.tin, profile.branchCode, fmt.tinStyle);
      const baseName =
        fmt.filenamePattern === 'tin_branch'
          ? `${tin9}${formatBranchForEbir(profile.branchCode, '5digit')}.xml`
          : fmt.filenamePattern === 'tin_hyphen'
            ? `${tinFormatted}.xml`
            : `profile_${tin9}.xml`;
      const targetPath = path.join(targetDir, baseName);
      const exists = fs.existsSync(targetPath);

      const xmlTag = fmt.entryTag || 'profile';
      const ind = fmt.indent || '  ';
      const decl = fmt.xmlDeclaration ? `${fmt.xmlDeclaration}${eol}` : `<?xml version="1.0" encoding="UTF-8"?>${eol}`;
      const body = buildAdaptedXmlEntry(profile, { ...fmt, entryTag: xmlTag, indent: '' }).replace(
        new RegExp(`^`, 'gm'),
        ''
      );
      const formatted = fmt.usesAttributes
        ? `${decl}${body.trim()}${eol}`
        : `${decl}<${xmlTag}>${eol}${Object.entries(fmt.fieldMap)
            .filter(([, tagName]) => Boolean(tagName))
            .map(([k, tagName]) => `${ind}<${tagName}>${escapeXml(getProfileFieldValue(profile, k as EbirProfileFieldKey, fmt))}</${tagName}>`)
            .join(eol)}${eol}</${xmlTag}>${eol}`;

      fs.writeFileSync(targetPath, formatted, 'utf8');
      return { ok: true, action: exists ? 'updated' : 'created', path: targetPath };
    }

    if (fmt.format === 'json') {
      const raw = JSON.parse(fs.readFileSync(fmt.sourcePath, 'utf8')) as unknown;
      const obj: Record<string, string> = {};
      for (const [k, rawKey] of Object.entries(fmt.fieldMap)) {
        if (rawKey) obj[rawKey] = getProfileFieldValue(profile, k as EbirProfileFieldKey, fmt);
      }
      const tinKey = fmt.fieldMap.tin!;
      if (Array.isArray(raw)) {
        const idx = raw.findIndex((r) => r && typeof r === 'object' && normalizeTin(String((r as Record<string, unknown>)[tinKey] ?? '')) === tin9);
        if (idx >= 0) {
          raw[idx] = { ...(raw[idx] as Record<string, unknown>), ...obj };
          fs.writeFileSync(fmt.sourcePath, JSON.stringify(raw, null, 2) + eol, 'utf8');
          return { ok: true, action: 'updated', path: fmt.sourcePath };
        }
        raw.push(obj);
        fs.writeFileSync(fmt.sourcePath, JSON.stringify(raw, null, 2) + eol, 'utf8');
        return { ok: true, action: 'appended', path: fmt.sourcePath };
      }
      return { ok: false, error: 'Single-object JSON overwrite requires explicit target path.' };
    }

    if (fmt.format === 'key_value') {
      const targetDir = path.dirname(fmt.sourcePath);
      const ext = path.extname(fmt.sourcePath) || '.cfg';
      const targetPath = path.join(targetDir, `profile_${tin9}${ext}`);
      const exists = fs.existsSync(targetPath);
      const lines = Object.entries(fmt.fieldMap)
        .filter(([, rawKey]) => Boolean(rawKey))
        .map(([k, rawKey]) => `${rawKey}=${getProfileFieldValue(profile, k as EbirProfileFieldKey, fmt)}`);
      fs.writeFileSync(targetPath, lines.join(eol) + eol, 'utf8');
      return { ok: true, action: exists ? 'updated' : 'created', path: targetPath };
    }

    return { ok: false, error: `Writing format "${fmt.format}" is not supported yet.` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to write profile file.' };
  }
}

/**
 * Removes a taxpayer entry from a non-XML shared profile file (JSON array or delimited CSV/TSV/pipe)
 * while preserving exact formatting and all other taxpayers.
 */
export function removeTaxpayerFromStructuredFile(
  filePath: string,
  targetTin9: string
): { handled: boolean; removedCount: number; remainingEntries: number; updatedContent: string } {
  if (targetTin9.length !== 9) {
    return { handled: false, removedCount: 0, remainingEntries: 0, updatedContent: '' };
  }
  const content = fs.readFileSync(filePath, 'utf8');
  const trimmed = content.trim();
  const eol = detectLineEnding(content);

  // JSON array or { profiles: [...] }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const filterArr = (arr: unknown[]) => {
        let removedCount = 0;
        const kept = arr.filter((item) => {
          if (!item || typeof item !== 'object') return true;
          const fm = extractFieldMap(
            Object.fromEntries(
              Object.entries(item as Record<string, unknown>).map(([k, v]) => [k, String(v ?? '')])
            )
          );
          if (fm.tin && normalizeTin(String((item as Record<string, unknown>)[fm.tin] ?? '')) === targetTin9) {
            removedCount++;
            return false;
          }
          return true;
        });
        return { removedCount, kept };
      };

      if (Array.isArray(parsed)) {
        const { removedCount, kept } = filterArr(parsed);
        if (removedCount > 0) {
          return {
            handled: true,
            removedCount,
            remainingEntries: kept.length,
            updatedContent: JSON.stringify(kept, null, 2) + eol,
          };
        }
      } else if (
        parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { profiles?: unknown[] }).profiles)
      ) {
        const obj = parsed as Record<string, unknown>;
        const { removedCount, kept } = filterArr(obj.profiles as unknown[]);
        if (removedCount > 0) {
          return {
            handled: true,
            removedCount,
            remainingEntries: kept.length,
            updatedContent: JSON.stringify({ ...obj, profiles: kept }, null, 2) + eol,
          };
        }
      }
    } catch {
      // Not valid JSON
    }
  }

  // Delimited table with header row
  const lines = content.split(/\r?\n/);
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length >= 2) {
    const header = nonEmpty[0];
    const delim = ['|', '\t', ';', ','].sort(
      (a, b) => header.split(b).length - header.split(a).length
    )[0];
    if (header.split(delim).length >= 2) {
      const headers = splitDelimitedLine(header, delim);
      const fm = extractFieldMap(Object.fromEntries(headers.map((h) => [h, ''])));
      const tinIdx = fm.tin ? headers.indexOf(fm.tin) : -1;
      if (tinIdx >= 0) {
        let removedCount = 0;
        const keptLines = [nonEmpty[0]];
        for (const row of nonEmpty.slice(1)) {
          const cols = splitDelimitedLine(row, delim);
          if (normalizeTin(cols[tinIdx] ?? '') === targetTin9) {
            removedCount++;
          } else {
            keptLines.push(row);
          }
        }
        if (removedCount > 0) {
          return {
            handled: true,
            removedCount,
            remainingEntries: keptLines.length - 1,
            updatedContent: keptLines.join(eol) + eol,
          };
        }
      }
    }
  }

  return { handled: false, removedCount: 0, remainingEntries: 0, updatedContent: content };
}
