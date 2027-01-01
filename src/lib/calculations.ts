/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { FiledReturn, SavingsEntry, SavingsTarget } from '../../shared/types';

export interface TaxSummaryStats {
  totalFiledCount: number;
  totalGrossSales: number;
  totalTaxDue: number;
  totalTaxCredits: number;
  totalPenalties: number;
  totalAmountPaid: number;
  totalSavedDeposits: number;
  totalWithdrawals: number;
  totalTaxPaymentsFromSavings: number;
  currentSavingsBalance: number;
  totalTargetAmount: number;
  savingsCoveragePct: number;
}

export function filterReturnsByYear(
  returns: FiledReturn[],
  year: number | 'all'
): FiledReturn[] {
  if (year === 'all') return returns;
  return returns.filter((r) => r.taxableYear === year);
}

export function getAvailableTaxYears(returns: FiledReturn[]): number[] {
  const years = new Set<number>();
  for (const r of returns) {
    if (Number.isFinite(r.taxableYear)) years.add(r.taxableYear);
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function computeTaxSummary(
  returns: FiledReturn[],
  savingsEntries: SavingsEntry[],
  savingsTargets: SavingsTarget[]
): TaxSummaryStats {
  const totalFiledCount = returns.length;
  const totalGrossSales = returns.reduce((sum, r) => sum + r.grossSales, 0);
  const totalTaxDue = returns.reduce((sum, r) => sum + r.taxDue, 0);
  const totalTaxCredits = returns.reduce((sum, r) => sum + r.taxCredits, 0);
  const totalPenalties = returns.reduce((sum, r) => sum + r.penalties, 0);
  const totalAmountPaid = returns.reduce((sum, r) => sum + r.amountPaid, 0);

  const totalSavedDeposits = savingsEntries
    .filter((e) => e.entryType === 'deposit')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalWithdrawals = savingsEntries
    .filter((e) => e.entryType === 'withdrawal')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalTaxPaymentsFromSavings = savingsEntries
    .filter((e) => e.entryType === 'tax_payment')
    .reduce((sum, e) => sum + e.amount, 0);

  const currentSavingsBalance = Math.max(
    0,
    Math.round((totalSavedDeposits - totalWithdrawals - totalTaxPaymentsFromSavings) * 100) / 100
  );
  const totalTargetAmount = savingsTargets.reduce((sum, t) => sum + t.targetAmount, 0);
  const savingsCoveragePct =
    totalTargetAmount > 0 ? Math.min(100, Math.round((currentSavingsBalance / totalTargetAmount) * 100)) : 0;

  return {
    totalFiledCount,
    totalGrossSales,
    totalTaxDue,
    totalTaxCredits,
    totalPenalties,
    totalAmountPaid,
    totalSavedDeposits,
    totalWithdrawals,
    totalTaxPaymentsFromSavings,
    currentSavingsBalance,
    totalTargetAmount,
    savingsCoveragePct,
  };
}

export function computeTargetProgress(
  target: SavingsTarget,
  entries: SavingsEntry[]
): { saved: number; remaining: number; pct: number } {
  let saved = 0;
  for (const e of entries) {
    if (
      e.formCode.toUpperCase() === target.formCode.toUpperCase() &&
      e.taxablePeriod.toLowerCase().trim() === target.taxablePeriod.toLowerCase().trim()
    ) {
      if (e.entryType === 'deposit') saved += e.amount;
      else if (e.entryType === 'withdrawal') saved -= e.amount;
    }
  }
  const safeSaved = Math.max(0, Math.round(saved * 100) / 100);
  const remaining = Math.max(0, Math.round((target.targetAmount - safeSaved) * 100) / 100);
  const pct = target.targetAmount > 0 ? Math.min(100, Math.round((safeSaved / target.targetAmount) * 100)) : 0;
  return { saved: safeSaved, remaining, pct };
}

export interface FormBreakdownRow {
  formCode: string;
  count: number;
  taxDue: number;
  amountPaid: number;
  grossSales: number;
}

export function computeBreakdownByForm(returns: FiledReturn[]): FormBreakdownRow[] {
  const map = new Map<string, FormBreakdownRow>();
  for (const r of returns) {
    const existing = map.get(r.formCode) ?? {
      formCode: r.formCode,
      count: 0,
      taxDue: 0,
      amountPaid: 0,
      grossSales: 0,
    };
    existing.count += 1;
    existing.taxDue += r.taxDue;
    existing.amountPaid += r.amountPaid;
    existing.grossSales += r.grossSales;
    map.set(r.formCode, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.amountPaid - a.amountPaid);
}

export function computeTimelineSeries(
  returns: FiledReturn[]
): { label: string; period: string; formCode: string; taxDue: number; amountPaid: number; dateFiled: string }[] {
  return [...returns]
    .sort((a, b) => a.dateFiled.localeCompare(b.dateFiled))
    .slice(-10)
    .map((r) => ({
      label: `${r.formCode} · ${r.returnPeriod}`,
      period: r.returnPeriod,
      formCode: r.formCode,
      taxDue: r.taxDue,
      amountPaid: r.amountPaid,
      dateFiled: r.dateFiled,
    }));
}
