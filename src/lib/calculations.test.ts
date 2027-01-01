import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBreakdownByForm, computeTargetProgress, computeTaxSummary } from './calculations';
import type { FiledReturn, SavingsEntry, SavingsTarget } from '../../shared/types';

const sampleReturns: FiledReturn[] = [
  {
    id: 'r1',
    sourceFile: '1701Q-Q1.xml',
    sourcePath: '/x/1',
    sourceType: 'ebirforms_xml',
    fileHash: 'h1',
    formCode: '1701Q',
    formVersion: 'v7.9',
    tin: '482-193-605',
    branchCode: '00000',
    taxpayerName: 'Test',
    returnPeriod: 'Q1 2026',
    periodEndDate: '2026-03-31',
    taxableYear: 2026,
    dateFiled: '2026-05-10',
    confirmationNumber: 'CONF-1',
    grossSales: 400000,
    taxableIncome: 150000,
    taxDue: 12000,
    taxCredits: 2000,
    penalties: 0,
    amountPayable: 10000,
    amountPaid: 10000,
    filingStatus: 'FILED',
    notes: '',
    syncedAt: '2026-05-10T00:00:00Z',
  },
  {
    id: 'r2',
    sourceFile: '2551Q-Q1.xml',
    sourcePath: '/x/2',
    sourceType: 'ebirforms_xml',
    fileHash: 'h2',
    formCode: '2551Q',
    formVersion: 'v7.9',
    tin: '482-193-605',
    branchCode: '00000',
    taxpayerName: 'Test',
    returnPeriod: 'Q1 2026',
    periodEndDate: '2026-03-31',
    taxableYear: 2026,
    dateFiled: '2026-04-20',
    confirmationNumber: 'CONF-2',
    grossSales: 400000,
    taxableIncome: 400000,
    taxDue: 12000,
    taxCredits: 0,
    penalties: 0,
    amountPayable: 12000,
    amountPaid: 12000,
    filingStatus: 'FILED',
    notes: '',
    syncedAt: '2026-04-20T00:00:00Z',
  },
];

const sampleEntries: SavingsEntry[] = [
  {
    id: 's1',
    entryType: 'deposit',
    formCode: '1701A',
    taxablePeriod: 'FY 2026',
    amount: 20000,
    entryDate: '2026-06-01',
    reference: 'REF-1',
    notes: '',
    createdAt: '2026-06-01T00:00:00Z',
  },
  {
    id: 's2',
    entryType: 'tax_payment',
    formCode: '1701Q',
    taxablePeriod: 'Q1 2026',
    amount: 5000,
    entryDate: '2026-06-05',
    reference: 'REF-2',
    notes: '',
    createdAt: '2026-06-05T00:00:00Z',
  },
];

const sampleTargets: SavingsTarget[] = [
  {
    id: 't1',
    formCode: '1701A',
    taxablePeriod: 'FY 2026',
    dueDate: '2027-04-15',
    targetAmount: 40000,
    notes: '',
    updatedAt: '2026-06-01T00:00:00Z',
  },
];

test('computeTaxSummary aggregates returns and savings balance accurately', () => {
  const stats = computeTaxSummary(sampleReturns, sampleEntries, sampleTargets);
  assert.equal(stats.totalFiledCount, 2);
  assert.equal(stats.totalTaxDue, 24000);
  assert.equal(stats.totalAmountPaid, 22000);
  assert.equal(stats.currentSavingsBalance, 15000);
  assert.equal(stats.savingsCoveragePct, 38);
});

test('computeTargetProgress computes saved, remaining, and percentage', () => {
  const prog = computeTargetProgress(sampleTargets[0], sampleEntries);
  assert.equal(prog.saved, 20000);
  assert.equal(prog.remaining, 20000);
  assert.equal(prog.pct, 50);
});

test('computeBreakdownByForm groups returns by form code', () => {
  const rows = computeBreakdownByForm(sampleReturns);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].formCode, '2551Q');
  assert.equal(rows[0].amountPaid, 12000);
});
