import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAnnualComplianceCalendar,
  computeUpcomingObligations,
  extractFormRevision,
  formatEbirTaxpayerName,
  formatPhp,
  formatTin,
  getNextDueCandidate,
  normalizeEbirIndividualName,
  normalizeFormCode,
  normalizeTin,
  parseEbirTaxpayerName,
  RDO_PRESETS,
} from './birForms';
import type { FiledReturn } from './types';

test('RDO_PRESETS includes RDO 009 La Trinidad and complete unique active codes', () => {
  const rdo009 = RDO_PRESETS.find((r) => r.code === '009');
  assert.ok(rdo009, 'RDO 009 should exist');
  assert.match(rdo009.name, /La Trinidad/i);

  const codes = new Set(RDO_PRESETS.map((r) => r.code));
  assert.equal(codes.size, RDO_PRESETS.length, 'RDO codes must be unique');
  assert.ok(RDO_PRESETS.length >= 120, 'Should include the complete official BIR RDO catalog');
  assert.ok(codes.has('001'));
  assert.ok(codes.has('044'));
  assert.ok(codes.has('088'));
  assert.ok(codes.has('110'));
  assert.ok(codes.has('113A'));
  assert.ok(codes.has('113B'));
  assert.ok(codes.has('125'));
});

test('normalizeFormCode handles eBIRForms aliases and v20xx form revisions', () => {
  assert.equal(normalizeFormCode('BIR Form 1701Q'), '1701Q');
  assert.equal(normalizeFormCode('1701Qv2018'), '1701Q');
  assert.equal(normalizeFormCode('2551Qv2018'), '2551Q');
  assert.equal(normalizeFormCode('1600PTv2018'), '1600-PT');
  assert.equal(normalizeFormCode('1600VTv2018'), '1600-VT');
  assert.equal(normalizeFormCode('0619e'), '0619-E');
  assert.equal(normalizeFormCode('1601eq'), '1601-EQ');
  assert.equal(normalizeFormCode('1601fq'), '1601-FQ');
  assert.equal(normalizeFormCode('1702rt'), '1702-RT');
  assert.equal(normalizeFormCode('2551q'), '2551Q');

  assert.equal(extractFormRevision('1600PTv2018'), 'v2018');
  assert.equal(extractFormRevision('1701Qv2018'), 'v2018');
  assert.equal(extractFormRevision('0619E'), '');
});

test('normalizeTin and formatTin produce consistent BIR formatting', () => {
  assert.equal(normalizeTin('123-456-789-00000'), '123456789');
  assert.equal(formatTin('123456789', '0'), '123-456-789-00000');
  assert.equal(formatTin(''), 'Not set');
});

test('eBIRForms taxpayer name helpers enforce Last Name, First Name, Middle Name format', () => {
  assert.equal(
    formatEbirTaxpayerName({ lastName: 'Reyes', firstName: 'Ana', middleName: 'Lopez' }),
    'Reyes, Ana, Lopez'
  );
  assert.equal(
    formatEbirTaxpayerName({ lastName: 'Reyes', firstName: 'Ana', middleName: '' }),
    'Reyes, Ana'
  );
  assert.deepEqual(parseEbirTaxpayerName('Reyes, Ana, Lopez'), {
    lastName: 'Reyes',
    firstName: 'Ana',
    middleName: 'Lopez',
  });
  assert.equal(normalizeEbirIndividualName('  Reyes ,  Ana ,  Lopez  '), 'Reyes, Ana, Lopez');
  assert.equal(normalizeEbirIndividualName('Acme Corp.'), 'Acme Corp.');
});

test('getNextDueCandidate computes accurate quarterly and annual due dates', () => {
  const ref = new Date(2026, 2, 10); // March 10, 2026
  const q1701 = getNextDueCandidate('1701Q', ref);
  assert.deepEqual(q1701, { periodLabel: 'Q1 2026', dueDate: '2026-05-15' });

  const annual = getNextDueCandidate('1701A', ref);
  assert.deepEqual(annual, { periodLabel: 'FY 2025', dueDate: '2026-04-15' });

  const pct = getNextDueCandidate('2551Q', ref);
  assert.deepEqual(pct, { periodLabel: 'Q1 2026', dueDate: '2026-04-25' });

  const eq = getNextDueCandidate('1601-EQ', ref);
  assert.deepEqual(eq, { periodLabel: 'Q1 2026', dueDate: '2026-04-30' });
});

test('computeUpcomingObligations marks already filed period as filed', () => {
  const filed: FiledReturn[] = [
    {
      id: 'ret-1',
      sourceFile: '1701Q.xml',
      sourcePath: '/sample/1701Q.xml',
      sourceType: 'ebirforms_xml',
      fileHash: 'abc',
      formCode: '1701Q',
      formVersion: 'v7.9.4.2',
      tin: '482-193-605',
      branchCode: '00000',
      taxpayerName: 'Test User',
      returnPeriod: 'Q1 2026',
      periodEndDate: '2026-03-31',
      taxableYear: 2026,
      dateFiled: '2026-04-20',
      confirmationNumber: 'BIR-CONF-001',
      grossSales: 250000,
      taxableIncome: 0,
      taxDue: 0,
      taxCredits: 0,
      penalties: 0,
      amountPayable: 0,
      amountPaid: 0,
      filingStatus: 'FILED',
      notes: '',
      syncedAt: '2026-04-20T08:00:00Z',
    },
  ];

  const ref = new Date(2026, 3, 25); // April 25, 2026
  const obligations = computeUpcomingObligations(['1701Q', '2551Q'], filed, ref);
  const q1701 = obligations.find((o) => o.formCode === '1701Q');
  const q2551 = obligations.find((o) => o.formCode === '2551Q');

  assert.equal(q1701?.status, 'filed');
  assert.equal(q2551?.status, 'due-soon');
  assert.equal(q2551?.daysUntilDue, 0);
  assert.equal(q2551?.periodLabel, 'Q1 2026');
});

test('formatPhp formats Philippine Peso amounts with two decimals', () => {
  assert.equal(formatPhp(12345.5), '₱12,345.50');
  assert.equal(formatPhp(0), '₱0.00');
});

test('computeAnnualComplianceCalendar maps filed, overdue, due-soon, and upcoming deadlines', () => {
  const filed: FiledReturn[] = [
    {
      id: 'r1',
      sourceFile: '1701A.xml',
      sourcePath: '/x',
      sourceType: 'ebirforms_xml',
      fileHash: 'h1',
      formCode: '1701A',
      formVersion: 'v7.9',
      tin: '123-456-789',
      branchCode: '00000',
      taxpayerName: 'Test',
      returnPeriod: 'FY 2025',
      periodEndDate: '2025-12-31',
      taxableYear: 2025,
      dateFiled: '2026-04-10',
      confirmationNumber: 'CONF-2025',
      grossSales: 100000,
      taxableIncome: 0,
      taxDue: 0,
      taxCredits: 0,
      penalties: 0,
      amountPayable: 0,
      amountPaid: 0,
      filingStatus: 'FILED',
      notes: '',
      syncedAt: '2026-04-10T00:00:00Z',
    },
  ];
  const ref = new Date(2026, 4, 1); // May 1, 2026
  const cal = computeAnnualComplianceCalendar(['1701A', '1701Q'], filed, 2026, ref);
  assert.equal(cal.length, 4);
  const annual = cal.find((d) => d.formCode === '1701A');
  const q1 = cal.find((d) => d.periodLabel === 'Q1 2026');
  const q2 = cal.find((d) => d.periodLabel === 'Q2 2026');
  assert.equal(annual?.status, 'filed');
  assert.equal(annual?.confirmationNumber, 'CONF-2025');
  assert.equal(q1?.status, 'due-soon');
  assert.equal(q2?.status, 'upcoming');
});
