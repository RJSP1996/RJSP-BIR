// server.ts
import express from "express";
import fs7 from "node:fs";
import path7 from "node:path";
import { fileURLToPath } from "node:url";

// shared/birForms.ts
var BIR_FORMS_CATALOG = [
  {
    code: "1701Q",
    title: "Quarterly Income Tax Return (Individuals, Estates & Trusts)",
    shortTitle: "Quarterly Income Tax",
    category: "Income Tax",
    frequency: "Quarterly",
    dueRule: "Q1: May 15 \xB7 Q2: Aug 15 \xB7 Q3: Nov 15",
    description: "Filed by self-employed individuals, professionals, and mixed-income earners for the first three quarters of the taxable year.",
    applicableTo: ["individual"]
  },
  {
    code: "1701A",
    title: "Annual Income Tax Return (8% Flat Rate or OSD)",
    shortTitle: "Annual Income Tax (8%/OSD)",
    category: "Income Tax",
    frequency: "Annual",
    dueRule: "April 15 following the taxable year",
    description: "Annual ITR for individuals earning purely from business/profession under the 8% income tax rate or graduated rates with Optional Standard Deduction.",
    applicableTo: ["individual", "non-vat"]
  },
  {
    code: "1701",
    title: "Annual Income Tax Return (Itemized / Mixed Income)",
    shortTitle: "Annual Income Tax (Full)",
    category: "Income Tax",
    frequency: "Annual",
    dueRule: "April 15 following the taxable year",
    description: "Annual ITR for individuals, estates, and trusts using itemized deductions or earning mixed compensation and business income.",
    applicableTo: ["individual"]
  },
  {
    code: "2551Q",
    title: "Quarterly Percentage Tax Return",
    shortTitle: "Quarterly Percentage Tax",
    category: "Business Tax",
    frequency: "Quarterly",
    dueRule: "25th day following the close of each taxable quarter",
    description: "Filed by Non-VAT taxpayers whose gross annual sales/receipts do not exceed \u20B13,000,000 (not opting for the 8% flat income tax rate).",
    applicableTo: ["individual", "non-individual", "non-vat"]
  },
  {
    code: "2550Q",
    title: "Quarterly Value-Added Tax Return",
    shortTitle: "Quarterly VAT Return",
    category: "Business Tax",
    frequency: "Quarterly",
    dueRule: "25th day following the close of each taxable quarter",
    description: "Filed by VAT-registered taxpayers reporting output VAT and creditable input VAT each quarter.",
    applicableTo: ["individual", "non-individual", "vat"]
  },
  {
    code: "0619-E",
    title: "Monthly Remittance Form of Creditable Income Taxes Withheld (Expanded)",
    shortTitle: "Monthly Expanded WHT",
    category: "Withholding Tax",
    frequency: "Monthly",
    dueRule: "10th day of the following month (Months 1 & 2 of each quarter)",
    description: "Remittance of expanded withholding taxes on rental, professional fees, and supplier payments for the first two months of each quarter.",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "1601-EQ",
    title: "Quarterly Remittance Return of Creditable Income Taxes Withheld (Expanded)",
    shortTitle: "Quarterly Expanded WHT",
    category: "Withholding Tax",
    frequency: "Quarterly",
    dueRule: "Last day of the month following the close of each quarter",
    description: "Quarterly reconciliation and remittance of expanded withholding taxes along with the Quarterly Alphalist of Payees (QAP).",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "1601-C",
    title: "Monthly Remittance Return of Income Taxes Withheld on Compensation",
    shortTitle: "Monthly Compensation WHT",
    category: "Withholding Tax",
    frequency: "Monthly",
    dueRule: "10th day of the following month (Jan 15 for December)",
    description: "Filed by employers withholding income tax from employee salaries and compensation.",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "1604-E",
    title: "Annual Information Return of Creditable Income Taxes Withheld (Expanded)",
    shortTitle: "Annual Expanded WHT Info",
    category: "Withholding Tax",
    frequency: "Annual",
    dueRule: "March 1 following the calendar year",
    description: "Annual summary of expanded withholding taxes remitted during the prior year.",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "1604-C",
    title: "Annual Information Return of Income Taxes Withheld on Compensation",
    shortTitle: "Annual Compensation Info",
    category: "Withholding Tax",
    frequency: "Annual",
    dueRule: "January 31 following the calendar year",
    description: "Annual employer summary of compensation income taxes withheld and employee alphalist.",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "1702Q",
    title: "Quarterly Income Tax Return for Corporations & Partnerships",
    shortTitle: "Corporate Quarterly ITR",
    category: "Income Tax",
    frequency: "Quarterly",
    dueRule: "60 days following the close of each of the first 3 quarters",
    description: "Quarterly income tax filing for domestic and resident foreign corporations and taxable partnerships.",
    applicableTo: ["non-individual"]
  },
  {
    code: "1702-RT",
    title: "Annual Income Tax Return for Corporations (Regular Rate)",
    shortTitle: "Corporate Annual ITR",
    category: "Income Tax",
    frequency: "Annual",
    dueRule: "15th day of the 4th month following close of taxable year (Apr 15)",
    description: "Annual income tax return for corporations subject only to regular corporate income tax rate.",
    applicableTo: ["non-individual"]
  },
  {
    code: "1600-PT",
    title: "Monthly Remittance Return of Other Percentage Taxes Withheld",
    shortTitle: "Monthly Percentage Tax WHT",
    category: "Withholding Tax",
    frequency: "Monthly",
    dueRule: "10th day of the following month",
    description: "Monthly withholding tax return (including v2018 revision) for percentage taxes withheld on government money payments.",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "1600-VT",
    title: "Monthly Remittance Return of Value-Added Tax Withheld",
    shortTitle: "Monthly VAT Withheld",
    category: "Withholding Tax",
    frequency: "Monthly",
    dueRule: "10th day of the following month",
    description: "Monthly withholding tax return (including v2018 revision) for VAT withheld on government payments and non-resident payees.",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "0619-F",
    title: "Monthly Remittance Form of Final Income Taxes Withheld",
    shortTitle: "Monthly Final WHT",
    category: "Withholding Tax",
    frequency: "Monthly",
    dueRule: "10th day of the following month (Months 1 & 2 of each quarter)",
    description: "Remittance of final income taxes withheld for the first two months of each quarter.",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "1601-FQ",
    title: "Quarterly Remittance Return of Final Income Taxes Withheld",
    shortTitle: "Quarterly Final WHT",
    category: "Withholding Tax",
    frequency: "Quarterly",
    dueRule: "Last day of the month following the close of each quarter",
    description: "Quarterly reconciliation and remittance of final income taxes withheld.",
    applicableTo: ["individual", "non-individual", "withholding"]
  },
  {
    code: "2550M",
    title: "Monthly Value-Added Tax Declaration",
    shortTitle: "Monthly VAT Return",
    category: "Business Tax",
    frequency: "Monthly",
    dueRule: "20th day following the close of the month (legacy pre-2023 periods)",
    description: "Monthly VAT declaration used prior to quarterly-only VAT filing under the TRAIN Law.",
    applicableTo: ["individual", "non-individual", "vat"]
  },
  {
    code: "1700",
    title: "Annual Income Tax Return (Purely Compensation Income)",
    shortTitle: "Annual Compensation ITR",
    category: "Income Tax",
    frequency: "Annual",
    dueRule: "April 15 following the taxable year",
    description: "Annual income tax return for individuals earning purely compensation income from two or more employers.",
    applicableTo: ["individual"]
  },
  {
    code: "1702-EX",
    title: "Annual Income Tax Return for Exempt Corporations",
    shortTitle: "Corporate Annual ITR (Exempt)",
    category: "Income Tax",
    frequency: "Annual",
    dueRule: "15th day of the 4th month following close of taxable year (Apr 15)",
    description: "Annual income tax return for corporations and partnerships exempt under the Tax Code or special laws.",
    applicableTo: ["non-individual"]
  },
  {
    code: "1702-MX",
    title: "Annual Income Tax Return for Corporations with Mixed Income",
    shortTitle: "Corporate Annual ITR (Mixed)",
    category: "Income Tax",
    frequency: "Annual",
    dueRule: "15th day of the 4th month following close of taxable year (Apr 15)",
    description: "Annual income tax return for corporations subject to multiple income tax rates or special/regular regimes.",
    applicableTo: ["non-individual"]
  },
  {
    code: "0605",
    title: "Payment Form (Other Payments / Voluntary / Deficiency)",
    shortTitle: "Payment Form",
    category: "Registration",
    frequency: "One-Time / Conditional",
    dueRule: "On or before applicable payment date (ARF repealed under EOPT Act)",
    description: "General BIR payment form for penalties, compromise fees, or other tax payments. Annual Registration Fee (\u20B1500) was ceased effective Jan 2024 under EOPT Act.",
    applicableTo: ["individual", "non-individual"]
  }
];
var FORM_BY_CODE = Object.fromEntries(
  BIR_FORMS_CATALOG.map((f) => [f.code.toUpperCase(), f])
);
function extractFormRevision(code) {
  const match = /(v20\d{2})$/i.exec(String(code ?? "").trim());
  return match ? `v${match[1].slice(1)}` : "";
}
function normalizeFormCode(code) {
  const cleaned = code.toUpperCase().replace(/^BIR\s*(FORM)?\s*/i, "").replace(/V20\d{2}$/i, "").replace(/[^A-Z0-9-]/g, "").trim();
  const compact = cleaned.replace(/-/g, "");
  if (compact === "0619E" || compact === "619E") return "0619-E";
  if (compact === "0619F" || compact === "619F") return "0619-F";
  if (compact === "1600PT") return "1600-PT";
  if (compact === "1600VT") return "1600-VT";
  if (compact === "1601EQ") return "1601-EQ";
  if (compact === "1601FQ") return "1601-FQ";
  if (compact === "1601C") return "1601-C";
  if (compact === "1604E") return "1604-E";
  if (compact === "1604C") return "1604-C";
  if (compact === "1702RT") return "1702-RT";
  if (compact === "1702EX") return "1702-EX";
  if (compact === "1702MX") return "1702-MX";
  if (compact === "1701Q") return "1701Q";
  if (compact === "1701A") return "1701A";
  if (compact === "1701") return "1701";
  if (compact === "1700") return "1700";
  if (compact === "2551Q") return "2551Q";
  if (compact === "2550Q") return "2550Q";
  if (compact === "2550M") return "2550M";
  if (compact === "1702Q") return "1702Q";
  if (compact === "0605" || compact === "605") return "0605";
  return cleaned;
}
function normalizeTin(tin) {
  const digits = (tin || "").replace(/\D/g, "");
  return digits.slice(0, 9);
}
function formatTin(tin, branchCode) {
  const digits = (tin || "").replace(/\D/g, "");
  if (!digits) return "Not set";
  const base = digits.slice(0, 9);
  const parts = [base.slice(0, 3), base.slice(3, 6), base.slice(6, 9)].filter(Boolean);
  const formattedBase = parts.join("-");
  if (branchCode && branchCode.trim()) {
    const cleanBranch = branchCode.replace(/\D/g, "").padStart(5, "0").slice(0, 5);
    return `${formattedBase}-${cleanBranch}`;
  }
  return formattedBase;
}
function formatEbirTaxpayerName(parts) {
  const last = String(parts.lastName ?? "").trim().replace(/\s+/g, " ");
  const first = String(parts.firstName ?? "").trim().replace(/\s+/g, " ");
  const middle = String(parts.middleName ?? "").trim().replace(/\s+/g, " ");
  return [last, first, middle].filter(Boolean).join(", ");
}
function parseEbirTaxpayerName(fullName) {
  const cleaned = String(fullName ?? "").trim();
  if (!cleaned) {
    return { lastName: "", firstName: "", middleName: "" };
  }
  if (cleaned.includes(",")) {
    const segments = cleaned.split(",").map((s) => s.trim().replace(/\s+/g, " "));
    return {
      lastName: segments[0] ?? "",
      firstName: segments[1] ?? "",
      middleName: segments.slice(2).filter(Boolean).join(" ")
    };
  }
  return {
    lastName: cleaned,
    firstName: "",
    middleName: ""
  };
}
function normalizeEbirIndividualName(rawName) {
  const trimmed = String(rawName ?? "").trim();
  if (!trimmed) return "";
  if (!trimmed.includes(",")) return trimmed.replace(/\s+/g, " ");
  return trimmed.split(",").map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean).join(", ");
}
function toIsoDate(year, month1Based, day) {
  const dt = new Date(Date.UTC(year, month1Based - 1, day));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function lastDayOfMonth(year, month1Based) {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}
function diffDaysUtc(fromIso, toIso) {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 864e5);
}
function todayIsoFromDate(ref) {
  const y = ref.getFullYear();
  const m = String(ref.getMonth() + 1).padStart(2, "0");
  const d = String(ref.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function getDueCandidatesForYear(formCode, year) {
  const code = normalizeFormCode(formCode);
  const y = year;
  switch (code) {
    case "1701Q":
      return [
        { periodLabel: `Q1 ${y}`, dueDate: toIsoDate(y, 5, 15) },
        { periodLabel: `Q2 ${y}`, dueDate: toIsoDate(y, 8, 15) },
        { periodLabel: `Q3 ${y}`, dueDate: toIsoDate(y, 11, 15) }
      ];
    case "1701A":
    case "1701":
    case "1700":
    case "1702-RT":
    case "1702-EX":
    case "1702-MX":
      return [{ periodLabel: `FY ${y - 1}`, dueDate: toIsoDate(y, 4, 15) }];
    case "2551Q":
    case "2550Q":
      return [
        { periodLabel: `Q4 ${y - 1}`, dueDate: toIsoDate(y, 1, 25) },
        { periodLabel: `Q1 ${y}`, dueDate: toIsoDate(y, 4, 25) },
        { periodLabel: `Q2 ${y}`, dueDate: toIsoDate(y, 7, 25) },
        { periodLabel: `Q3 ${y}`, dueDate: toIsoDate(y, 10, 25) }
      ];
    case "1601-EQ":
    case "1601-FQ":
      return [
        { periodLabel: `Q4 ${y - 1}`, dueDate: toIsoDate(y, 1, lastDayOfMonth(y, 1)) },
        { periodLabel: `Q1 ${y}`, dueDate: toIsoDate(y, 4, lastDayOfMonth(y, 4)) },
        { periodLabel: `Q2 ${y}`, dueDate: toIsoDate(y, 7, lastDayOfMonth(y, 7)) },
        { periodLabel: `Q3 ${y}`, dueDate: toIsoDate(y, 10, lastDayOfMonth(y, 10)) }
      ];
    case "0619-E":
    case "0619-F": {
      const months = [
        { dueMonth: 2, label: `Jan ${y}` },
        { dueMonth: 3, label: `Feb ${y}` },
        { dueMonth: 5, label: `Apr ${y}` },
        { dueMonth: 6, label: `May ${y}` },
        { dueMonth: 8, label: `Jul ${y}` },
        { dueMonth: 9, label: `Aug ${y}` },
        { dueMonth: 11, label: `Oct ${y}` },
        { dueMonth: 12, label: `Nov ${y}` }
      ];
      return months.map((m) => ({ periodLabel: m.label, dueDate: toIsoDate(y, m.dueMonth, 10) }));
    }
    case "1600-PT":
    case "1600-VT": {
      const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const list = [{ periodLabel: `Dec ${y - 1}`, dueDate: toIsoDate(y, 1, 10) }];
      for (let m = 1; m <= 11; m++) {
        list.push({ periodLabel: `${names[m - 1]} ${y}`, dueDate: toIsoDate(y, m + 1, 10) });
      }
      return list;
    }
    case "2550M": {
      const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const list = [{ periodLabel: `Dec ${y - 1}`, dueDate: toIsoDate(y, 1, 20) }];
      for (let m = 1; m <= 11; m++) {
        list.push({ periodLabel: `${names[m - 1]} ${y}`, dueDate: toIsoDate(y, m + 1, 20) });
      }
      return list;
    }
    case "1601-C": {
      const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const list = [{ periodLabel: `Dec ${y - 1}`, dueDate: toIsoDate(y, 1, 15) }];
      for (let m = 1; m <= 11; m++) {
        list.push({ periodLabel: `${names[m - 1]} ${y}`, dueDate: toIsoDate(y, m + 1, 10) });
      }
      return list;
    }
    case "1604-E":
      return [{ periodLabel: `FY ${y - 1}`, dueDate: toIsoDate(y, 3, 1) }];
    case "1604-C":
      return [{ periodLabel: `FY ${y - 1}`, dueDate: toIsoDate(y, 1, 31) }];
    case "1702Q":
      return [
        { periodLabel: `Q1 ${y}`, dueDate: toIsoDate(y, 5, 30) },
        { periodLabel: `Q2 ${y}`, dueDate: toIsoDate(y, 8, 29) },
        { periodLabel: `Q3 ${y}`, dueDate: toIsoDate(y, 11, 29) }
      ];
    default:
      return [];
  }
}
function getNextDueCandidate(formCode, referenceDate = /* @__PURE__ */ new Date()) {
  const refIso = todayIsoFromDate(referenceDate);
  const year = referenceDate.getFullYear();
  const candidates = [
    ...getDueCandidatesForYear(formCode, year),
    ...getDueCandidatesForYear(formCode, year + 1)
  ];
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return candidates.find((c) => c.dueDate >= refIso) ?? candidates[candidates.length - 1] ?? null;
}
function computeAnnualComplianceCalendar(requiredForms, filedReturns, year, referenceDate = /* @__PURE__ */ new Date()) {
  const refIso = todayIsoFromDate(referenceDate);
  const deadlines = [];
  const seenForms = /* @__PURE__ */ new Set();
  for (const rawCode of requiredForms) {
    const code = normalizeFormCode(rawCode);
    if (!code || seenForms.has(code)) continue;
    seenForms.add(code);
    const def = FORM_BY_CODE[code];
    if (!def) continue;
    const matchingReturns = filedReturns.filter((r) => normalizeFormCode(r.formCode) === code);
    const items = getDueCandidatesForYear(code, year);
    for (const item of items) {
      const [, mStr, dStr] = item.dueDate.split("-");
      const daysUntilDue = diffDaysUtc(refIso, item.dueDate);
      const filed = matchingReturns.find(
        (r) => r.returnPeriod.toLowerCase().trim() === item.periodLabel.toLowerCase().trim()
      );
      let status = "upcoming";
      if (filed) {
        status = "filed";
      } else if (daysUntilDue < 0) {
        status = "overdue";
      } else if (daysUntilDue <= 30) {
        status = "due-soon";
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
        dateFiled: filed?.dateFiled
      });
    }
  }
  return deadlines.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.formCode.localeCompare(b.formCode));
}
function computeUpcomingObligations(requiredForms, filedReturns, referenceDate = /* @__PURE__ */ new Date()) {
  const refIso = todayIsoFromDate(referenceDate);
  const obligations = [];
  const seen = /* @__PURE__ */ new Set();
  for (const rawCode of requiredForms) {
    const code = normalizeFormCode(rawCode);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const def = FORM_BY_CODE[code];
    if (!def) continue;
    const matchingReturns = filedReturns.filter((r) => normalizeFormCode(r.formCode) === code).sort((a, b) => b.dateFiled.localeCompare(a.dateFiled));
    const latest = matchingReturns[0];
    const candidate = getNextDueCandidate(code, referenceDate);
    if (!candidate) {
      obligations.push({
        formCode: def.code,
        title: def.shortTitle,
        frequency: def.frequency,
        periodLabel: "As needed",
        dueDate: "",
        daysUntilDue: 999,
        status: "upcoming",
        dueRule: def.dueRule,
        lastFiledPeriod: latest?.returnPeriod,
        lastFiledDate: latest?.dateFiled
      });
      continue;
    }
    const daysUntilDue = diffDaysUtc(refIso, candidate.dueDate);
    const alreadyFiledThisPeriod = matchingReturns.some(
      (r) => r.returnPeriod.toLowerCase().trim() === candidate.periodLabel.toLowerCase().trim()
    );
    let status = "upcoming";
    if (alreadyFiledThisPeriod) {
      status = "filed";
    } else if (daysUntilDue < 0) {
      status = "overdue";
    } else if (daysUntilDue <= 30) {
      status = "due-soon";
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
      lastFiledDate: latest?.dateFiled
    });
  }
  return obligations.sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return a.formCode.localeCompare(b.formCode);
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });
}
var RDO_PRESETS = [
  // RR 1 — Calasiao, Pangasinan
  { code: "001", name: "Laoag City, Ilocos Norte" },
  { code: "002", name: "Vigan City, Ilocos Sur" },
  { code: "003", name: "San Fernando City, La Union" },
  { code: "004", name: "Calasiao, Central Pangasinan" },
  { code: "005", name: "Alaminos City, West Pangasinan" },
  { code: "006", name: "Urdaneta City, East Pangasinan" },
  // RR 2 — Cordillera Administrative Region (CAR)
  { code: "007", name: "Bangued, Abra" },
  { code: "008", name: "Baguio City" },
  { code: "009", name: "La Trinidad, Benguet" },
  { code: "010", name: "Bontoc, Mountain Province" },
  { code: "011", name: "Tabuk City, Kalinga" },
  { code: "012", name: "Lagawe, Ifugao" },
  // RR 3 — Tuguegarao City, Cagayan
  { code: "013", name: "Tuguegarao City, Cagayan" },
  { code: "014", name: "Bayombong, Nueva Vizcaya" },
  { code: "015", name: "Naguilian, Isabela" },
  { code: "016", name: "Cabarroguis, Quirino" },
  // RR 4 — City of San Fernando, Pampanga
  { code: "017A", name: "Tarlac City, Tarlac" },
  { code: "017B", name: "Paniqui, Tarlac" },
  { code: "018", name: "Olongapo City, Zambales" },
  { code: "019", name: "Subic Bay Freeport Zone" },
  { code: "020", name: "Balanga City, Bataan" },
  { code: "021A", name: "Angeles City, North Pampanga" },
  { code: "021B", name: "San Fernando City, South Pampanga" },
  { code: "021C", name: "Clark Freeport Zone" },
  { code: "022", name: "Baler, Aurora" },
  { code: "023A", name: "Talavera, North Nueva Ecija" },
  { code: "023B", name: "Cabanatuan City, South Nueva Ecija" },
  // RR 5 — Caloocan City
  { code: "024", name: "Valenzuela City" },
  { code: "025A", name: "Plaridel, Bulacan" },
  { code: "025B", name: "Sta. Maria, Bulacan" },
  { code: "026", name: "Malabon-Navotas" },
  { code: "027", name: "Caloocan City" },
  // RR 7A — Quezon City
  { code: "028", name: "Novaliches" },
  { code: "038", name: "North Quezon City" },
  { code: "039", name: "South Quezon City" },
  { code: "040", name: "Cubao" },
  // RR 6 — City of Manila
  { code: "029", name: "Tondo-San Nicolas" },
  { code: "030", name: "Binondo" },
  { code: "031", name: "Sta. Cruz, Manila" },
  { code: "032", name: "Quiapo-Sampaloc-San Miguel-Sta. Mesa" },
  { code: "033", name: "Intramuros-Ermita-Malate" },
  { code: "034", name: "Paco-Pandacan-Sta. Ana-San Andres" },
  // MIMAROPA / Region IV-B (RR 6 / RR 9B historic numbering)
  { code: "035", name: "Odiongan, Romblon" },
  { code: "036", name: "Puerto Princesa City, Palawan" },
  { code: "037", name: "San Jose, Occidental Mindoro" },
  // RR 7B — East NCR
  { code: "041", name: "Mandaluyong City" },
  { code: "042", name: "San Juan City" },
  { code: "043", name: "Pasig City" },
  { code: "045", name: "Marikina City" },
  { code: "046", name: "Cainta-Taytay, Rizal" },
  // RR 8A — Makati City
  { code: "047", name: "East Makati" },
  { code: "048", name: "West Makati" },
  { code: "049", name: "North Makati" },
  { code: "050", name: "South Makati" },
  // RR 8B — South NCR
  { code: "044", name: "Taguig-Pateros" },
  { code: "051", name: "Pasay City" },
  { code: "052", name: "Para\xF1aque City" },
  { code: "053A", name: "Las Pi\xF1as City" },
  { code: "053B", name: "Muntinlupa City" },
  // RR 9A — CaBaMiRo (Cavite / Batangas / Mindoro / Romblon)
  { code: "054A", name: "Trece Martires City, East Cavite" },
  { code: "054B", name: "Bacoor City, West Cavite" },
  { code: "058", name: "Batangas City, West Batangas" },
  { code: "059", name: "Lipa City, East Batangas" },
  { code: "063", name: "Calapan City, Oriental Mindoro" },
  // RR 9B — LaQueMar (Laguna / Quezon / Marinduque)
  { code: "055", name: "San Pablo City, East Laguna" },
  { code: "056", name: "Calamba City, Central Laguna" },
  { code: "057", name: "Bi\xF1an City, West Laguna" },
  { code: "060", name: "Lucena City, North Quezon" },
  { code: "061", name: "Gumaca, South Quezon" },
  { code: "062", name: "Boac, Marinduque" },
  // RR 10 — Legazpi City, Bicol Region
  { code: "064", name: "Talisay, Camarines Norte" },
  { code: "065", name: "Naga City, Camarines Sur" },
  { code: "066", name: "Iriga City, Camarines Sur" },
  { code: "067", name: "Legazpi City, Albay" },
  { code: "068", name: "Sorsogon City, Sorsogon" },
  { code: "069", name: "Virac, Catanduanes" },
  { code: "070", name: "Masbate City, Masbate" },
  // RR 11 — Iloilo City
  { code: "071", name: "Kalibo, Aklan" },
  { code: "072", name: "Roxas City, Capiz" },
  { code: "073", name: "San Jose, Antique" },
  { code: "074", name: "Iloilo City" },
  { code: "075", name: "Zarraga, Iloilo" },
  // RR 12 — Bacolod City
  { code: "076", name: "Victorias City, Negros Occidental" },
  { code: "077", name: "Bacolod City" },
  { code: "078", name: "Binalbagan, Negros Occidental" },
  { code: "079", name: "Dumaguete City, Negros Oriental" },
  // RR 13 — Cebu City
  { code: "080", name: "Mandaue City" },
  { code: "081", name: "Cebu City North" },
  { code: "082", name: "Cebu City South" },
  { code: "083", name: "Talisay City, Cebu" },
  { code: "084", name: "Tagbilaran City, Bohol" },
  // RR 14 — Eastern Visayas
  { code: "085", name: "Catarman, Northern Samar" },
  { code: "086", name: "Borongan City, Eastern Samar" },
  { code: "087", name: "Calbayog City, Samar" },
  { code: "088", name: "Tacloban City, Leyte" },
  { code: "089", name: "Ormoc City, Leyte" },
  { code: "090", name: "Maasin City, Southern Leyte" },
  // RR 15 — Zamboanga City
  { code: "091", name: "Dipolog City, Zamboanga del Norte" },
  { code: "092", name: "Pagadian City, Zamboanga del Sur" },
  { code: "093A", name: "Zamboanga City" },
  { code: "093B", name: "Ipil, Zamboanga Sibugay" },
  { code: "094", name: "Isabela City, Basilan" },
  { code: "095", name: "Jolo, Sulu" },
  { code: "096", name: "Bongao, Tawi-Tawi" },
  // RR 16 — Cagayan de Oro City
  { code: "097", name: "Gingoog City, Misamis Oriental" },
  { code: "098", name: "Cagayan de Oro City" },
  { code: "099", name: "Malaybalay City, Bukidnon" },
  { code: "100", name: "Ozamiz City, Misamis Occidental" },
  { code: "101", name: "Iligan City, Lanao del Norte" },
  { code: "102", name: "Marawi City, Lanao del Sur" },
  // RR 17 — Butuan City (Caraga)
  { code: "103", name: "Butuan City, Agusan del Norte" },
  { code: "104", name: "Bayugan City, Agusan del Sur" },
  { code: "105", name: "Surigao City, Surigao del Norte" },
  { code: "106", name: "Tandag City, Surigao del Sur" },
  // RR 18 — Koronadal City
  { code: "107", name: "Cotabato City" },
  { code: "108", name: "Kidapawan City, North Cotabato" },
  { code: "109", name: "Tacurong City, Sultan Kudarat" },
  { code: "110", name: "General Santos City" },
  { code: "111", name: "Koronadal City, South Cotabato" },
  // RR 19 — Davao City
  { code: "112", name: "Tagum City, Davao del Norte" },
  { code: "113A", name: "West Davao City" },
  { code: "113B", name: "East Davao City" },
  { code: "114", name: "Mati City, Davao Oriental" },
  { code: "115", name: "Digos City, Davao del Sur" },
  // Large Taxpayers Service (LTS) Divisions
  { code: "116", name: "Regular LT Audit Division I" },
  { code: "121", name: "Excise LT Regulatory Division I" },
  { code: "122", name: "Large Taxpayers District Office \u2014 Makati" },
  { code: "123", name: "Large Taxpayers District Office \u2014 Cebu" },
  { code: "124", name: "Excise LT Regulatory Division II" },
  { code: "125", name: "Regular LT Audit Division II" },
  { code: "126", name: "Regular LT Audit Division III" },
  { code: "132", name: "East Davao / Special LT Unit" }
].sort((a, b) => a.code.localeCompare(b.code, void 0, { numeric: true }));

// shared/ebirParser.ts
function decodeXmlEntities(input) {
  return input.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, num) => {
    const code = Number(num);
    return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCharCode(code) : "";
  }).replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
    const code = parseInt(hex, 16);
    return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCharCode(code) : "";
  }).replace(/&amp;/g, "&");
}
function extractXmlTags(xmlContent) {
  const tags = /* @__PURE__ */ new Map();
  if (!xmlContent || typeof xmlContent !== "string") return tags;
  const sanitized = xmlContent.replace(/<!DOCTYPE[\s\S]*?>/gi, "").replace(/<!ENTITY[\s\S]*?>/gi, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<\?xml[\s\S]*?\?>/gi, "");
  const leafPattern = /<([A-Za-z0-9_.:-]+)(?:\s[^>]*)?>(?:\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*|([^<]*))<\/\1>/g;
  let match;
  while ((match = leafPattern.exec(sanitized)) !== null) {
    const rawName = match[1].includes(":") ? match[1].split(":").pop() : match[1];
    const key = rawName.toLowerCase();
    const rawVal = match[2] !== void 0 ? match[2] : match[3] ?? "";
    const value = decodeXmlEntities(rawVal).trim();
    if (!tags.has(key) || value !== "" && tags.get(key) === "") {
      tags.set(key, value);
    }
    if (key === "div") {
      const eq = value.indexOf("=");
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
        }
        if (divRawKey.includes(":") && !tags.has("__ebirformprefix")) {
          const prefix = divRawKey.split(":")[0].replace(/^frm/i, "").trim();
          if (/^\d{4}/.test(prefix)) {
            tags.set("__ebirformprefix", prefix);
          }
        }
        const strippedKey = (divRawKey.includes(":") ? divRawKey.split(":").pop() : divRawKey).toLowerCase();
        const cleanedDivVal = divRawVal.trim();
        if (strippedKey && (!tags.has(strippedKey) || cleanedDivVal !== "" && tags.get(strippedKey) === "")) {
          tags.set(strippedKey, cleanedDivVal);
        }
      }
    }
  }
  const attrTagPattern = /<([A-Za-z0-9_.:-]+)\s+([^>]*?)>/g;
  while ((match = attrTagPattern.exec(sanitized)) !== null) {
    const attrsStr = match[2].replace(/\/\s*$/, "");
    const attrPattern = /([A-Za-z0-9_:-]+)\s*=\s*"([^"]*)"/g;
    let attrMatch;
    while ((attrMatch = attrPattern.exec(attrsStr)) !== null) {
      const aKey = attrMatch[1].toLowerCase();
      const aVal = decodeXmlEntities(attrMatch[2]).trim();
      if (!tags.has(aKey) && aVal !== "") {
        tags.set(aKey, aVal);
      }
    }
  }
  return tags;
}
function pickTag(tags, keys) {
  for (const k of keys) {
    const val = tags.get(k.toLowerCase());
    if (val !== void 0 && val.trim() !== "") {
      return val.trim();
    }
  }
  return "";
}
function parseMoney(raw) {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₱,\s]/g, "").replace(/\(([^)]+)\)/, "-$1");
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}
function parseIsoDate(raw) {
  if (!raw) return "";
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, "0");
    const d = isoMatch[3].padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const phMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(trimmed);
  if (phMatch) {
    const m = phMatch[1].padStart(2, "0");
    const d = phMatch[2].padStart(2, "0");
    const y = phMatch[3];
    return `${y}-${m}-${d}`;
  }
  const compactMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(trimmed);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  }
  return "";
}
var MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function daysInMonth(year, month1Based) {
  const last = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  return String(last).padStart(2, "0");
}
function isQuarterlyFormCode(formCode) {
  return formCode.endsWith("Q") || formCode === "1601-EQ" || formCode === "1601-FQ";
}
function isAnnualFormCode(formCode) {
  return formCode === "1701A" || formCode === "1701" || formCode === "1700" || formCode === "1702-RT" || formCode === "1702-EX" || formCode === "1702-MX" || formCode.startsWith("1604");
}
function extractPeriodSegmentFromFilename(filename) {
  const base = filename.replace(/\.(xml|ebir)$/i, "").replace(/#[^#]*#?$/i, "").trim();
  const parts = base.split("-").filter(Boolean);
  let candidate = parts.length >= 2 ? parts[parts.length - 1] : base;
  if (/^\d{4}(?:[A-Z-]{0,4})(?:v20\d{2})?$/i.test(candidate) && parts.length === 2) {
    candidate = "";
  }
  let amendmentVersion = "";
  const amendMatch = /(V\d+)$/i.exec(candidate);
  if (amendMatch && !/^V20\d{2}$/i.test(amendMatch[1])) {
    amendmentVersion = amendMatch[1].toUpperCase();
    candidate = candidate.slice(0, candidate.length - amendMatch[1].length);
  }
  return { token: candidate, amendmentVersion };
}
function derivePeriodFromFilenameOrTags(filename, tags, formCode) {
  const { token: filePeriodToken, amendmentVersion } = extractPeriodSegmentFromFilename(filename);
  const rawPeriod = pickTag(tags, [
    "returnPeriod",
    "txtReturnPeriod",
    "rtnPeriod",
    "taxablePeriod",
    "period",
    "frmPeriod",
    "txtForPeriod"
  ]);
  const rawYear = pickTag(tags, ["taxableYear", "txtYear", "txtYearEndedYear", "year", "yr"]);
  const rawQuarter = pickTag(tags, ["quarter", "txtQuarter", "qtr", "radQuarter", "optQuarter", "optQtr"]);
  const rawMonth = pickTag(tags, ["month", "txtMonth", "txtForMonth", "txtYearEndedMonth", "mo"]);
  const parsedEnd = parseIsoDate(rawPeriod);
  if (rawYear && rawQuarter && /^\d{4}$/.test(rawYear)) {
    const y = Number(rawYear);
    const qNum = Number(rawQuarter.replace(/\D/g, ""));
    if (qNum >= 1 && qNum <= 4) {
      const endMonths = { 1: "03-31", 2: "06-30", 3: "09-30", 4: "12-31" };
      return {
        returnPeriod: `Q${qNum} ${y}`,
        periodEndDate: parsedEnd || `${y}-${endMonths[qNum]}`,
        taxableYear: y,
        amendmentVersion
      };
    }
  }
  if (parsedEnd) {
    const [yStr, mStr] = parsedEnd.split("-");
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
      amendmentVersion
    };
  }
  const mmYyyyTag = /^(\d{1,2})[-/](20\d{2})$/.exec(rawPeriod);
  if (mmYyyyTag) {
    const m = Number(mmYyyyTag[1]);
    const y = Number(mmYyyyTag[2]);
    if (m >= 1 && m <= 12) {
      const endDate = `${y}-${String(m).padStart(2, "0")}-${daysInMonth(y, m)}`;
      if (isQuarterlyFormCode(formCode)) {
        return { returnPeriod: `Q${Math.ceil(m / 3)} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
      }
      if (isAnnualFormCode(formCode)) {
        return { returnPeriod: `FY ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
      }
      return { returnPeriod: `${MONTH_NAMES[m - 1]} ${y}`, periodEndDate: endDate, taxableYear: y, amendmentVersion };
    }
  }
  if (rawYear && rawMonth && /^\d{4}$/.test(rawYear)) {
    const y = Number(rawYear);
    const m = Number(rawMonth.replace(/\D/g, ""));
    if (m >= 1 && m <= 12) {
      const endDate = `${y}-${String(m).padStart(2, "0")}-${daysInMonth(y, m)}`;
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
    const y = yearMatch ? Number(yearMatch[1]) : (/* @__PURE__ */ new Date()).getFullYear();
    return { returnPeriod: rawPeriod, periodEndDate: `${y}-12-31`, taxableYear: y, amendmentVersion };
  }
  const qtrFileMatch = /^(?:(0[1-9]|1[0-2]))?(20\d{2})Q([1-4])$/i.exec(filePeriodToken);
  if (qtrFileMatch) {
    const y = Number(qtrFileMatch[2]);
    const q = Number(qtrFileMatch[3]);
    const endMonths = { 1: "03-31", 2: "06-30", 3: "09-30", 4: "12-31" };
    return {
      returnPeriod: `Q${q} ${y}`,
      periodEndDate: `${y}-${endMonths[q]}`,
      taxableYear: y,
      amendmentVersion
    };
  }
  const fullDateMatch = /^(0[1-9]|1[0-2])([0-2]\d|3[01])(20\d{2})$/.exec(filePeriodToken);
  if (fullDateMatch) {
    const m = Number(fullDateMatch[1]);
    const d = Number(fullDateMatch[2]);
    const y = Number(fullDateMatch[3]);
    const endDate = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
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
      amendmentVersion
    };
  }
  const monthYearMatch = /^(0[1-9]|1[0-2])(20\d{2})$/.exec(filePeriodToken);
  if (monthYearMatch) {
    const m = Number(monthYearMatch[1]);
    const y = Number(monthYearMatch[2]);
    const endDate = `${y}-${String(m).padStart(2, "0")}-${daysInMonth(y, m)}`;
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
      amendmentVersion
    };
  }
  const annualFileMatch = /^(20\d{2})$/.exec(filePeriodToken);
  if (annualFileMatch) {
    const y = Number(annualFileMatch[1]);
    return { returnPeriod: `FY ${y}`, periodEndDate: `${y}-12-31`, taxableYear: y, amendmentVersion };
  }
  const legacyFileMatch = /(\d{2})(\d{2})(20\d{2})/.exec(filename.replace(/v20\d{2}/gi, ""));
  if (legacyFileMatch) {
    const m = Number(legacyFileMatch[1]);
    const d = Number(legacyFileMatch[2]);
    const y = Number(legacyFileMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const endDate = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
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
        amendmentVersion
      };
    }
  }
  const yr = (/* @__PURE__ */ new Date()).getFullYear();
  return { returnPeriod: `FY ${yr}`, periodEndDate: `${yr}-12-31`, taxableYear: yr, amendmentVersion };
}
function inferFormCodeAndRevision(filename, tags) {
  const fromTag = pickTag(tags, ["formCode", "frmCode", "txtFormCode", "birForm", "formType", "form"]);
  if (fromTag) {
    return {
      formCode: normalizeFormCode(fromTag),
      formRevision: extractFormRevision(fromTag)
    };
  }
  const fnMatch = /(1701Qv20\d{2}|1701Av20\d{2}|1701v20\d{2}|1700v20\d{2}|1702-?RTv20\d{2}|1702-?EXv20\d{2}|1702-?MXv20\d{2}|1702Qv20\d{2}|2551Qv20\d{2}|2550Qv20\d{2}|2550Mv20\d{2}|0619-?Ev20\d{2}|0619-?Fv20\d{2}|1601-?EQv20\d{2}|1601-?FQv20\d{2}|1601-?Cv20\d{2}|1600-?PTv20\d{2}|1600-?VTv20\d{2}|1604-?Ev20\d{2}|1604-?Cv20\d{2}|0605v20\d{2}|1701Q|1701A|1701|1700|1702-?RT|1702-?EX|1702-?MX|1702Q|2551Q|2550Q|2550M|0619-?E|0619-?F|1601-?EQ|1601-?FQ|1601-?C|1600-?PT|1600-?VT|1604-?E|1604-?C|0605)/i.exec(
    filename
  );
  if (fnMatch) {
    return {
      formCode: normalizeFormCode(fnMatch[1]),
      formRevision: extractFormRevision(fnMatch[1])
    };
  }
  const fromPrefix = pickTag(tags, ["__ebirformprefix"]);
  if (fromPrefix) {
    return {
      formCode: normalizeFormCode(fromPrefix),
      formRevision: extractFormRevision(fromPrefix)
    };
  }
  return { formCode: "", formRevision: "" };
}
function isTruthyFlag(val) {
  const lower = val.trim().toLowerCase();
  return lower === "true" || lower === "yes" || lower === "1" || lower === "y" || lower === "confirmed" || lower === "filed" || lower === "submitted";
}
function isExplicitlyDraftOrUnfiled(val) {
  const lower = val.trim().toLowerCase();
  return lower === "draft" || lower === "unfiled" || lower === "unsent" || lower === "saved" || lower === "pending" || lower === "incomplete" || lower === "false" || lower === "no" || lower === "0";
}
function parseEbirXml(xmlContent, sourceFile, sourcePath, fileHash, fallbackDate) {
  const trimmed = (xmlContent || "").trim();
  if (!trimmed.startsWith("<") || !trimmed.includes(">")) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: "File is not a valid XML document."
    };
  }
  if (/<!ENTITY\s+/i.test(trimmed)) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: "XML containing external entity declarations was rejected."
    };
  }
  const tags = extractXmlTags(trimmed);
  if (tags.size === 0) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: "No readable BIR XML fields found."
    };
  }
  const { formCode, formRevision } = inferFormCodeAndRevision(sourceFile, tags);
  if (!formCode) {
    return {
      isValidXml: false,
      isFiled: false,
      exclusionReason: "Unable to determine BIR form code."
    };
  }
  const fnTinMatch = /^(\d{9})(\d{5})?-/.exec(sourceFile.trim());
  let rawTin = pickTag(tags, ["tin", "txtTIN", "taxpayerTIN"]);
  let tin = normalizeTin(rawTin);
  if (tin.length !== 9) {
    const t1 = pickTag(tags, ["txtTIN1", "tin1", "confirmtin1"]).replace(/\D/g, "");
    const t2 = pickTag(tags, ["txtTIN2", "tin2", "confirmtin2"]).replace(/\D/g, "");
    const t3 = pickTag(tags, ["txtTIN3", "tin3", "confirmtin3"]).replace(/\D/g, "");
    const combined = `${t1}${t2}${t3}`;
    if (combined.length >= 9) {
      rawTin = combined;
      tin = normalizeTin(combined);
    } else if (fnTinMatch?.[1]) {
      rawTin = fnTinMatch[1];
      tin = normalizeTin(fnTinMatch[1]);
    }
  }
  const rawBranch = pickTag(tags, ["branchCode", "txtBranchCode", "branch", "txtBranch", "tin4", "txtTIN4", "confirmtin4"]) || fnTinMatch?.[2] || "";
  const branchCode = rawBranch ? rawBranch.replace(/\D/g, "").padStart(5, "0").slice(0, 5) : "00000";
  const taxpayerName = pickTag(tags, ["taxpayerName", "txtTaxpayerName", "txtTPName", "registeredName", "name", "fn"]);
  const filingStatusRaw = pickTag(tags, ["filingStatus", "status", "submissionStatus", "txtStatus"]);
  const confirmNo = pickTag(tags, [
    "confirmationNumber",
    "confirmNo",
    "txtConfirmNo",
    "emailConfirmationNo",
    "referenceNo",
    "efpsRefNo",
    "filingReference"
  ]);
  const emailConfirmedRaw = pickTag(tags, ["emailConfirmed", "isEmailConfirmed", "isFiled", "submitted", "filed"]);
  const dateFiledRaw = pickTag(tags, ["dateFiled", "txtDateFiled", "filingDate", "dateSubmitted", "submittedAt"]);
  const dateFiled = parseIsoDate(dateFiledRaw);
  const periodInfo = derivePeriodFromFilenameOrTags(sourceFile, tags, formCode);
  const isInRdoCopyFolder = /(?:^|[\\/])IAF_RDO_Copy(?:[\\/]|$)/i.test(sourcePath);
  const hasEmailSubmissionStamp = /#[^#@\s]+@[^#\s]+\.[^#\s]+#/i.test(sourceFile);
  const explicitlyUnfiled = filingStatusRaw && isExplicitlyDraftOrUnfiled(filingStatusRaw) || emailConfirmedRaw && isExplicitlyDraftOrUnfiled(emailConfirmedRaw);
  const hasProofOfFiling = confirmNo.length >= 4 || Boolean(dateFiled) || filingStatusRaw && isTruthyFlag(filingStatusRaw) || emailConfirmedRaw && isTruthyFlag(emailConfirmedRaw) || isInRdoCopyFolder || hasEmailSubmissionStamp;
  if (explicitlyUnfiled || !hasProofOfFiling) {
    return {
      isValidXml: true,
      isFiled: false,
      rawFormCode: formCode,
      rawPeriod: periodInfo.returnPeriod,
      rawTin: tin,
      exclusionReason: explicitlyUnfiled ? `Marked as ${filingStatusRaw || "unfiled draft"} \u2014 excluded from filed returns.` : "No filing confirmation number, filing date, or submitted status found \u2014 excluded as unfiled draft."
    };
  }
  const grossSales = parseMoney(
    pickTag(tags, ["grossSales", "txtGrossSales", "sales", "totalSales", "txtTotalSales", "grossReceipts"])
  );
  const taxableIncome = parseMoney(
    pickTag(tags, ["taxableIncome", "txtTaxableIncome", "netTaxableIncome", "taxBase", "txtTaxBase", "txtTotalIncome"])
  );
  const taxDue = parseMoney(
    pickTag(tags, [
      "taxDue",
      "txtTaxDue",
      "incomeTaxDue",
      "totalTaxDue",
      "txtTotalTaxDue",
      "percentageTaxDue",
      "vatPayable",
      "txtTotalTaxRequired",
      "txtTotalTaxesWithheld",
      "txtTaxWithheld",
      "txtRemittance"
    ])
  );
  const taxCredits = parseMoney(
    pickTag(tags, ["taxCredits", "txtTaxCredits", "totalTaxCredits", "txtTotalTaxCredits", "creditableTax", "totalPayments", "txtLessCredits"])
  );
  let penalties = parseMoney(
    pickTag(tags, ["penalties", "txtPenalties", "totalPenalties", "txtTotalPenalties", "surchargeAndInterest"])
  );
  if (penalties === 0) {
    const surcharge = parseMoney(pickTag(tags, ["txtSurcharge", "surcharge"]));
    const interest = parseMoney(pickTag(tags, ["txtInterest", "interest"]));
    const compromise = parseMoney(pickTag(tags, ["txtCompromise", "compromise"]));
    penalties = Math.round((surcharge + interest + compromise) * 100) / 100;
  }
  const amountPayableRaw = pickTag(tags, [
    "totalAmountPayable",
    "txtTotalAmountPayable",
    "amountPayable",
    "netTaxPayable",
    "txtNetTaxPayable",
    "txtNetAmountPayable",
    "txtTaxPayable",
    "payable"
  ]);
  const amountPayable = amountPayableRaw ? parseMoney(amountPayableRaw) : Math.max(0, Math.round((taxDue - taxCredits + penalties) * 100) / 100);
  const amountPaidRaw = pickTag(tags, ["amountPaid", "txtAmountPaid", "txtTaxPaid", "paidAmount", "totalPaid"]);
  const amountPaid = amountPaidRaw ? parseMoney(amountPaidRaw) : amountPayable;
  const formVersion = pickTag(tags, ["formVersion", "version", "eBirVersion", "packageVersion"]) || formRevision || "v7.9";
  const rawNotes = pickTag(tags, ["notes", "remarks", "txtRemarks"]);
  const notes = rawNotes || (periodInfo.amendmentVersion ? `Amended return (${periodInfo.amendmentVersion})` : "");
  return {
    isValidXml: true,
    isFiled: true,
    rawFormCode: formCode,
    rawPeriod: periodInfo.returnPeriod,
    rawTin: tin,
    record: {
      sourceFile,
      sourcePath,
      sourceType: "ebirforms_xml",
      fileHash,
      formCode,
      formVersion,
      tin: formatTin(tin),
      branchCode,
      taxpayerName: taxpayerName || "Unknown Taxpayer",
      returnPeriod: periodInfo.returnPeriod,
      periodEndDate: periodInfo.periodEndDate,
      taxableYear: periodInfo.taxableYear,
      dateFiled: dateFiled || fallbackDate || periodInfo.periodEndDate,
      confirmationNumber: confirmNo || `${isInRdoCopyFolder || hasEmailSubmissionStamp ? "IAF" : "XML"}-${fileHash.slice(0, 10).toUpperCase()}`,
      grossSales,
      taxableIncome,
      taxDue,
      taxCredits,
      penalties,
      amountPayable,
      amountPaid,
      filingStatus: "FILED",
      notes
    }
  };
}
function csvEscape(value) {
  const str = value === null || value === void 0 ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

// server/db.ts
import fs4 from "node:fs";
import path4 from "node:path";
import crypto2 from "node:crypto";
import { DatabaseSync } from "node:sqlite";

// server/attachments.ts
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
var MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
var ALLOWED_EXTENSIONS = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".eml": "message/rfc822",
  ".msg": "application/vnd.ms-outlook",
  ".txt": "text/plain; charset=utf-8"
};
function getAttachmentsDir() {
  const base = process.env.RJSP_BIR_DATA_DIR ? path.resolve(process.env.RJSP_BIR_DATA_DIR) : path.resolve(process.cwd(), "data");
  return path.join(base, "attachments");
}
function validateAttachmentUpload(originalFilename, base64Data) {
  const cleanName = path.basename(String(originalFilename || "").trim()).replace(/[\r\n\0]/g, "_");
  if (!cleanName) return { error: "Filename is required." };
  const ext = path.extname(cleanName).toLowerCase();
  const mimeType = ALLOWED_EXTENSIONS[ext];
  if (!mimeType) {
    return {
      error: "Unsupported file type. Allowed: PDF, PNG, JPG, EML, MSG, or TXT."
    };
  }
  const stripped = String(base64Data || "").replace(/^data:[^;]+;base64,/, "").trim();
  if (!stripped) return { error: "Attachment file content is empty." };
  const buffer = Buffer.from(stripped, "base64");
  if (buffer.length === 0) return { error: "Attachment file content is invalid." };
  if (buffer.length > MAX_ATTACHMENT_BYTES) {
    return { error: "Attachment exceeds the 10 MB size limit." };
  }
  return { safeName: cleanName.slice(0, 180), ext, mimeType, buffer };
}
function saveAttachmentBuffer(ext, buffer) {
  const dir = getAttachmentsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const storageName = `att_${crypto.randomUUID()}${ext}`;
  const target = path.resolve(dir, storageName);
  if (!target.startsWith(dir + path.sep)) {
    throw new Error("Invalid attachment path.");
  }
  fs.writeFileSync(target, buffer);
  return storageName;
}
function readAttachmentBuffer(storageName) {
  const dir = getAttachmentsDir();
  const safeBase = path.basename(storageName);
  const target = path.resolve(dir, safeBase);
  if (!target.startsWith(dir + path.sep) || !fs.existsSync(target)) {
    return null;
  }
  return fs.readFileSync(target);
}
function attachmentFileExists(storageName) {
  const dir = getAttachmentsDir();
  const safeBase = path.basename(storageName);
  const target = path.resolve(dir, safeBase);
  return target.startsWith(dir + path.sep) && fs.existsSync(target);
}
function deleteAttachmentFile(storageName) {
  const dir = getAttachmentsDir();
  const safeBase = path.basename(storageName);
  const target = path.resolve(dir, safeBase);
  if (target.startsWith(dir + path.sep) && fs.existsSync(target)) {
    try {
      fs.unlinkSync(target);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

// server/ebirCleanup.ts
import fs3 from "node:fs";
import path3 from "node:path";

// server/ebirProfileFormat.ts
import fs2 from "node:fs";
import path2 from "node:path";
var MAX_SCAN_DEPTH = 3;
var MAX_SCAN_FILES = 1500;
var MAX_FILE_BYTES = 5 * 1024 * 1024;
var PROFILE_DIR_NAMES = /* @__PURE__ */ new Set(["profile", "profiles", "taxpayer", "taxpayers"]);
var PROFILE_EXTENSIONS = /* @__PURE__ */ new Set([".xml", ".ebir", ".json", ".cfg", ".ini", ".properties", ".csv", ".tsv", ".dat", ".txt"]);
var FIELD_KEY_PATTERNS = [
  ["tin", /^(?:txt)?(?:tp)?tin(?:_?no|_?num|_?number)?$/i],
  ["branchCode", /^(?:txt)?(?:branch|br)(?:_?code|_?cd)?$/i],
  ["lastName", /^(?:txt)?(?:tp|taxpayer)?(?:last_?name|l_?name|surname|family_?name)$/i],
  ["firstName", /^(?:txt)?(?:tp|taxpayer)?(?:first_?name|f_?name|given_?name)$/i],
  ["middleName", /^(?:txt)?(?:tp|taxpayer)?(?:middle_?name|m_?name|middle_?initial|mi)$/i],
  ["fullName", /^(?:txt)?(?:tp|taxpayer)?(?:full_?|reg(?:istered)?_?)?name$/i],
  ["tradeName", /^(?:txt)?(?:trade|business|bus|dba)_?name$/i],
  ["rdoCode", /^(?:txt)?rdo(?:_?code|_?cd)?$/i],
  ["lineOfBusiness", /^(?:txt)?(?:line_?of_?business|lob|business_?activity|activity)$/i],
  ["psicCode", /^(?:txt)?psic(?:_?code|_?cd)?$/i],
  ["streetAddress", /^(?:txt)?(?:street|unit|bldg|address|registered_?address|reg_?addr|addr1?)$/i],
  ["barangay", /^(?:txt)?(?:barangay|brgy)$/i],
  ["cityMunicipality", /^(?:txt)?(?:city|municipality|city_?municipality|addr2?)$/i],
  ["province", /^(?:txt)?(?:province|prov|region)$/i],
  ["zipCode", /^(?:txt)?(?:zip|zip_?code|postal|postal_?code)$/i],
  ["email", /^(?:txt)?(?:e?mail|email_?addr(?:ess)?)$/i],
  ["contactNumber", /^(?:txt)?(?:contact|contact_?no|contact_?number|tel|telephone|phone|mobile)$/i]
];
var FIELD_KEY_LOOSE_PATTERNS = [
  ["tin", /tin/i],
  ["branchCode", /branch/i],
  ["tradeName", /trade|dba/i],
  ["lastName", /last.*name|lname|surname|family.*name/i],
  ["firstName", /first.*name|fname|given.*name/i],
  ["middleName", /middle.*name|mname|middle.*init/i],
  ["fullName", /taxpayer.*name|tp.*name|full.*name|reg.*name|registered.*name|entity.*name|^name$/i],
  ["rdoCode", /rdo/i],
  ["lineOfBusiness", /line.*bus|lob|activity/i],
  ["psicCode", /psic/i],
  ["barangay", /brgy|barangay/i],
  ["cityMunicipality", /city|municip/i],
  ["province", /prov/i],
  ["zipCode", /zip|postal/i],
  ["streetAddress", /street|address|addr/i],
  ["email", /mail/i],
  ["contactNumber", /contact|phone|mobile|tel/i]
];
function matchFieldKey(rawKey) {
  const cleaned = rawKey.trim().replace(/^.*:/, "");
  for (const [canonical, re] of FIELD_KEY_PATTERNS) {
    if (re.test(cleaned)) return canonical;
  }
  for (const [canonical, re] of FIELD_KEY_LOOSE_PATTERNS) {
    if (re.test(cleaned)) return canonical;
  }
  return null;
}
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function decodeXml(value) {
  return value.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function isRealFile(filePath) {
  try {
    const stat = fs2.lstatSync(filePath);
    return stat.isFile() && !stat.isSymbolicLink() && stat.size <= MAX_FILE_BYTES;
  } catch {
    return false;
  }
}
var SKIP_PROFILE_SCAN_DIRS = /* @__PURE__ */ new Set([
  "iaf_rdo_copy",
  "saves",
  "savefile",
  "success",
  "logfile",
  "node_modules",
  ".git",
  "jre",
  "java",
  "bin",
  "lib",
  "help",
  "docs",
  "xslt",
  "xsd",
  "schema",
  "schemas",
  "fonts",
  "images",
  "img",
  "css",
  "js",
  "classes",
  "logs",
  "temp",
  "tmp",
  "install"
]);
function isProfileCandidatePath(fullPath) {
  const parts = fullPath.split(/[\\/]/).map((p) => p.toLowerCase());
  const base = parts[parts.length - 1] ?? "";
  if (base.includes("profile") || base.includes("taxpayer")) return true;
  if (parts.slice(0, -1).some((p) => PROFILE_DIR_NAMES.has(p))) return true;
  return false;
}
function collectProfileCandidateFiles(rootDir, depth = 0, out = []) {
  if (depth > MAX_SCAN_DEPTH || out.length >= MAX_SCAN_FILES) return out;
  let entries;
  try {
    entries = fs2.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return out;
  }
  const sorted = [...entries].sort((a, b) => {
    const aPrio = PROFILE_DIR_NAMES.has(a.name.toLowerCase()) || /profile|taxpayer/i.test(a.name) ? 0 : 1;
    const bPrio = PROFILE_DIR_NAMES.has(b.name.toLowerCase()) || /profile|taxpayer/i.test(b.name) ? 0 : 1;
    return aPrio - bPrio || a.name.localeCompare(b.name);
  });
  const insideProfileDir = rootDir.split(/[\\/]/).some((part) => PROFILE_DIR_NAMES.has(part.toLowerCase()));
  for (const entry of sorted) {
    if (out.length >= MAX_SCAN_FILES) break;
    if (entry.isSymbolicLink()) continue;
    const full = path2.resolve(rootDir, entry.name);
    if (!full.startsWith(rootDir + path2.sep)) continue;
    if (entry.isDirectory()) {
      const lower = entry.name.toLowerCase();
      if (SKIP_PROFILE_SCAN_DIRS.has(lower)) continue;
      collectProfileCandidateFiles(full, depth + 1, out);
    } else if (entry.isFile()) {
      const ext = path2.extname(entry.name).toLowerCase();
      const allowedExt = PROFILE_EXTENSIONS.has(ext) || insideProfileDir && ext === "";
      if (allowedExt && isProfileCandidatePath(full)) {
        out.push(full);
      }
    }
  }
  return out;
}
function detectLineEnding(content) {
  const crlf = (content.match(/\r\n/g) ?? []).length;
  const lf = (content.match(/(?<!\r)\n/g) ?? []).length;
  return crlf > lf ? "\r\n" : "\n";
}
function detectIndent(content) {
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const m = /^(\s+)<\w/.exec(line);
    if (m && m[1].length > 0 && m[1].length <= 8) return m[1];
  }
  return "  ";
}
function detectTinStyle(sampleRawTin) {
  const trimmed = sampleRawTin.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length >= 12) return "with_branch";
  if (trimmed.includes("-")) return "hyphenated";
  return "compact";
}
function detectBranchStyle(sampleRawBranch) {
  const digits = sampleRawBranch.trim().replace(/\D/g, "");
  if (digits.length === 3) return "3digit";
  if (digits.length >= 4) return "5digit";
  return "none";
}
function detectFilenamePattern(filename, isShared) {
  if (isShared) return "shared_file";
  if (/^\d{12,14}/.test(filename)) return "tin_branch";
  if (/^\d{3}-\d{3}-\d{3}/.test(filename)) return "tin_hyphen";
  return "profile_prefix";
}
function formatTinForEbir(tin, branchCode, style) {
  const tin9 = normalizeTin(tin);
  if (tin9.length !== 9) return tin.trim();
  const br5 = String(branchCode || "00000").replace(/\D/g, "").padStart(5, "0").slice(0, 5);
  if (style === "with_branch") return `${tin9}${br5}`;
  if (style === "hyphenated") return `${tin9.slice(0, 3)}-${tin9.slice(3, 6)}-${tin9.slice(6, 9)}`;
  return tin9;
}
function formatBranchForEbir(branchCode, style) {
  const digits = String(branchCode || "00000").replace(/\D/g, "");
  if (style === "3digit") return digits.padStart(3, "0").slice(-3);
  if (style === "5digit") return digits.padStart(5, "0").slice(0, 5);
  return digits.padStart(5, "0").slice(0, 5);
}
function getProfileFieldValue(profile, key, fmt) {
  switch (key) {
    case "tin":
      return formatTinForEbir(profile.tin, profile.branchCode, fmt.tinStyle);
    case "branchCode":
      return formatBranchForEbir(profile.branchCode, fmt.branchStyle);
    case "fullName":
      return normalizeEbirIndividualName(profile.fullName);
    case "lastName":
      return parseEbirTaxpayerName(profile.fullName).lastName;
    case "firstName":
      return parseEbirTaxpayerName(profile.fullName).firstName;
    case "middleName":
      return parseEbirTaxpayerName(profile.fullName).middleName;
    case "tradeName":
      return profile.tradeName.trim();
    case "rdoCode":
      return profile.rdoCode.trim();
    case "lineOfBusiness":
      return profile.lineOfBusiness.trim();
    case "psicCode":
      return profile.psicCode.trim();
    case "streetAddress":
      return profile.streetAddress.trim();
    case "barangay":
      return profile.barangay.trim();
    case "cityMunicipality":
      return profile.cityMunicipality.trim();
    case "province":
      return profile.province.trim();
    case "zipCode":
      return profile.zipCode.trim();
    case "email":
      return profile.email.trim();
    case "contactNumber":
      return profile.contactNumber.trim();
  }
}
function parseAttributes(attrText) {
  const map = {};
  const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*["']([^"']*)["']/g;
  let m;
  while ((m = attrRe.exec(attrText)) !== null) {
    map[m[1]] = decodeXml(m[2]);
  }
  return map;
}
function parseChildTags(innerXml) {
  const map = {};
  const tagRe = /<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?>([^<]*)<\/\1>/g;
  let m;
  while ((m = tagRe.exec(innerXml)) !== null) {
    if (!(m[1] in map)) {
      map[m[1]] = decodeXml(m[2]).trim();
    }
  }
  return map;
}
function extractFieldMap(rawPairs) {
  const map = {};
  for (const key of Object.keys(rawPairs)) {
    const canonical = matchFieldKey(key);
    if (canonical && !map[canonical]) {
      map[canonical] = key;
    }
  }
  return map;
}
function mapPairsToProfileRecord(sourcePath, rawPairs, fieldMap) {
  const get = (k) => {
    const rawKey = fieldMap[k];
    return rawKey ? (rawPairs[rawKey] ?? "").trim() : "";
  };
  const rawTin = get("tin");
  const tin9 = normalizeTin(rawTin);
  const lastName = get("lastName");
  const firstName = get("firstName");
  const middleName = get("middleName");
  const composedFromParts = lastName || firstName || middleName ? formatEbirTaxpayerName({ lastName, firstName, middleName }) : "";
  const fullName = composedFromParts || normalizeEbirIndividualName(get("fullName"));
  if (tin9.length !== 9 && !fullName) return null;
  const digits = rawTin.replace(/\D/g, "");
  const inferredBranch = get("branchCode") || (digits.length >= 12 ? digits.slice(9, 14).padStart(5, "0") : "00000");
  return {
    sourcePath,
    tin: tin9.length === 9 ? formatTin(tin9) : rawTin,
    branchCode: inferredBranch.replace(/\D/g, "").padStart(5, "0").slice(0, 5),
    fullName,
    tradeName: get("tradeName"),
    rdoCode: get("rdoCode"),
    lineOfBusiness: get("lineOfBusiness"),
    psicCode: get("psicCode"),
    streetAddress: get("streetAddress"),
    barangay: get("barangay"),
    cityMunicipality: get("cityMunicipality"),
    province: get("province"),
    zipCode: get("zipCode"),
    email: get("email"),
    contactNumber: get("contactNumber")
  };
}
function safeDecodeUriComponent(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
function cleanEbirDivValue(raw) {
  const decoded = safeDecodeUriComponent(raw).trim();
  return decoded === "*" ? "" : decoded;
}
function inspectEbirDivProfileContent(filePath, content) {
  const cleaned = content.replace(/^\uFEFF/, "");
  const divRe = /<div(?:\s[^>]*)?>([\s\S]*?)<\/div>/gi;
  const pairs = {};
  const orderedKeys = [];
  let divCount = 0;
  let m;
  while ((m = divRe.exec(cleaned)) !== null) {
    const inner = m[1].trim();
    const eq = inner.indexOf("=");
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
  const lowerPairs = {};
  for (const [k, v] of Object.entries(pairs)) {
    lowerPairs[k.toLowerCase()] = v;
  }
  const pick = (...keys) => {
    for (const k of keys) {
      const val = lowerPairs[k.toLowerCase()];
      if (val !== void 0 && val !== "") return val;
    }
    return "";
  };
  const tin1 = pick("tin1", "confirmtin1", "txttin1").replace(/\D/g, "");
  const tin2 = pick("tin2", "confirmtin2", "txttin2").replace(/\D/g, "");
  const tin3 = pick("tin3", "confirmtin3", "txttin3").replace(/\D/g, "");
  const combinedSplitTin = `${tin1}${tin2}${tin3}`;
  const rawTin = combinedSplitTin.length >= 9 ? combinedSplitTin : pick("tin", "txttin", "tptin");
  const tin9 = normalizeTin(rawTin);
  const rawBranch = pick("tin4", "confirmtin4", "branchcode", "branch", "txtbranchcode");
  const branchDigits = rawBranch.replace(/\D/g, "");
  const branchCode = (branchDigits || "00000").padStart(5, "0").slice(0, 5);
  const lastName = pick("ln", "lname", "lastname", "surname");
  const firstName = pick("fname", "firstname", "givenname");
  const middleName = pick("mn", "mname", "middlename");
  const composedFromParts = lastName || firstName || middleName ? formatEbirTaxpayerName({ lastName, firstName, middleName }) : "";
  const rawFullName = pick("fn", "fullname", "taxpayername", "txttpname", "regname", "registeredname", "name");
  const fullName = composedFromParts || normalizeEbirIndividualName(rawFullName);
  if (tin9.length !== 9 && !fullName) return null;
  const fieldMap = {};
  if (combinedSplitTin.length >= 9 || "tin1" in lowerPairs) {
    fieldMap.tin = "tin1+tin2+tin3";
  } else if ("tin" in lowerPairs) {
    fieldMap.tin = "tin";
  }
  if ("tin4" in lowerPairs) fieldMap.branchCode = "tin4";
  if ("fn" in lowerPairs || rawFullName) fieldMap.fullName = "fn";
  if ("tn" in lowerPairs || "tradename" in lowerPairs) fieldMap.tradeName = "tn";
  if ("rdo" in lowerPairs) fieldMap.rdoCode = "rdo";
  if ("lob" in lowerPairs) fieldMap.lineOfBusiness = "lob";
  if ("psic" in lowerPairs) fieldMap.psicCode = "psic";
  if ("regaddr" in lowerPairs) fieldMap.streetAddress = "regAddr";
  if ("brgy" in lowerPairs) fieldMap.barangay = "brgy";
  if ("city" in lowerPairs) fieldMap.cityMunicipality = "city";
  if ("prov" in lowerPairs) fieldMap.province = "prov";
  if ("zip" in lowerPairs) fieldMap.zipCode = "zip";
  if ("email" in lowerPairs || "confirmemail" in lowerPairs) fieldMap.email = "email";
  if ("telno" in lowerPairs) fieldMap.contactNumber = "telNo";
  const declMatch = /^(<\?xml[^?]*\?>)/i.exec(cleaned.trimStart());
  const rec = {
    sourcePath: filePath,
    tin: tin9.length === 9 ? formatTin(tin9) : rawTin,
    branchCode,
    fullName,
    tradeName: pick("tn", "tradename", "businessname"),
    rdoCode: pick("rdo", "rdocode", "txtrdo"),
    lineOfBusiness: pick("lob", "lineofbusiness"),
    psicCode: pick("psic", "psiccode"),
    streetAddress: pick("regaddr", "streetaddress", "address", "street"),
    barangay: pick("brgy", "barangay"),
    cityMunicipality: pick("city", "citymunicipality", "municipality"),
    province: pick("prov", "province"),
    zipCode: pick("zip", "zipcode", "postalcode"),
    email: pick("email", "confirmemail", "emailaddress"),
    contactNumber: pick("telno", "contactnumber", "contact", "mobile", "phone")
  };
  return {
    format: {
      detected: true,
      scannedDirectory: path2.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path2.basename(filePath),
      format: "ebir_div_xml",
      xmlDeclaration: declMatch ? declMatch[1] : "<?xml version='1.0'?>",
      containerTag: null,
      entryTag: "div",
      usesAttributes: false,
      delimiter: null,
      hasHeader: false,
      lineEnding: detectLineEnding(cleaned),
      indent: "        ",
      tinStyle: "compact",
      branchStyle: branchDigits.length === 3 ? "3digit" : "5digit",
      filenamePattern: detectFilenamePattern(path2.basename(filePath), false),
      fieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: 1,
      notes: `Detected official eBIRForms profile XML (<div>key=val</div>) in ${path2.basename(filePath)}.`
    },
    profiles: [rec]
  };
}
function inspectXmlProfileContent(filePath, content) {
  if (/<!ENTITY|<!DOCTYPE/i.test(content)) return null;
  if (!content.trimStart().startsWith("<")) return null;
  const declMatch = /^(<\?xml[^?]*\?>)/i.exec(content.trimStart());
  const xmlDeclaration = declMatch ? declMatch[1] : null;
  const body = content.replace(/<\?xml[^?]*\?>/i, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  const rootMatch = /^<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?>([\s\S]*)<\/\1>\s*$/.exec(body);
  if (!rootMatch) return null;
  const rootTag = rootMatch[1];
  const rootInner = rootMatch[2];
  const lineEnding = detectLineEnding(content);
  const indent = detectIndent(content);
  const blockCounts = /* @__PURE__ */ new Map();
  const childBlockRe = /<([A-Za-z_][\w:.-]*)(\s[^>]*)?>([\s\S]*?)<\/\1>|<([A-Za-z_][\w:.-]*)(\s[^>/]*?)\/>/g;
  const blocks = [];
  let bm;
  while ((bm = childBlockRe.exec(rootInner)) !== null) {
    const tag = bm[1] ?? bm[4];
    const attrs = bm[2] ?? bm[5] ?? "";
    const inner = bm[3] ?? "";
    blocks.push({ tag, attrs, inner });
    blockCounts.set(tag, (blockCounts.get(tag) ?? 0) + 1);
  }
  let sharedTag = null;
  for (const [tag, count] of blockCounts.entries()) {
    if (count < 1) continue;
    const tagBlocks = blocks.filter((b) => b.tag === tag);
    const hasTin = tagBlocks.some((b) => {
      const pairs2 = { ...parseAttributes(b.attrs), ...parseChildTags(b.inner) };
      return Boolean(extractFieldMap(pairs2).tin);
    });
    if (hasTin && (count >= 2 || /profile|taxpayer|record|item|row/i.test(tag))) {
      sharedTag = tag;
      break;
    }
  }
  if (sharedTag) {
    const tagBlocks = blocks.filter((b) => b.tag === sharedTag);
    const mergedFieldMap = {};
    const profiles = [];
    let usesAttributes2 = false;
    let sampleTin2 = "";
    let sampleBranch2 = "";
    for (const b of tagBlocks) {
      const attrPairs2 = parseAttributes(b.attrs);
      const childPairs2 = parseChildTags(b.inner);
      if (Object.keys(childPairs2).length === 0 && Object.keys(attrPairs2).length > 0) {
        usesAttributes2 = true;
      }
      const pairs2 = { ...attrPairs2, ...childPairs2 };
      const fm = extractFieldMap(pairs2);
      for (const [k, v] of Object.entries(fm)) {
        if (!mergedFieldMap[k] && v) {
          mergedFieldMap[k] = v;
        }
      }
      if (!sampleTin2 && fm.tin && pairs2[fm.tin]) sampleTin2 = pairs2[fm.tin];
      if (!sampleBranch2 && fm.branchCode && pairs2[fm.branchCode]) sampleBranch2 = pairs2[fm.branchCode];
      const rec2 = mapPairsToProfileRecord(filePath, pairs2, fm);
      if (rec2) profiles.push(rec2);
    }
    if (!mergedFieldMap.tin) return null;
    return {
      format: {
        detected: true,
        scannedDirectory: path2.dirname(filePath),
        sourcePath: filePath,
        sourceFilename: path2.basename(filePath),
        format: "xml_shared",
        xmlDeclaration,
        containerTag: rootTag,
        entryTag: sharedTag,
        usesAttributes: usesAttributes2,
        delimiter: null,
        hasHeader: false,
        lineEnding,
        indent,
        tinStyle: detectTinStyle(sampleTin2),
        branchStyle: detectBranchStyle(sampleBranch2),
        filenamePattern: "shared_file",
        fieldMap: mergedFieldMap,
        sampleFilesScanned: 1,
        sampleProfilesFound: profiles.length,
        notes: `Detected shared XML profile registry (<${rootTag}> / <${sharedTag}>) in ${path2.basename(filePath)}.`
      },
      profiles
    };
  }
  const attrPairs = parseAttributes(rootMatch[0].slice(0, rootMatch[0].indexOf(">") + 1));
  const childPairs = parseChildTags(rootInner);
  const usesAttributes = Object.keys(childPairs).length === 0 && Object.keys(attrPairs).length > 0;
  const pairs = { ...attrPairs, ...childPairs };
  const fieldMap = extractFieldMap(pairs);
  if (!fieldMap.tin) return null;
  const rec = mapPairsToProfileRecord(filePath, pairs, fieldMap);
  const sampleTin = fieldMap.tin ? pairs[fieldMap.tin] ?? "" : "";
  const sampleBranch = fieldMap.branchCode ? pairs[fieldMap.branchCode] ?? "" : "";
  return {
    format: {
      detected: true,
      scannedDirectory: path2.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path2.basename(filePath),
      format: "xml_single",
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
      filenamePattern: detectFilenamePattern(path2.basename(filePath), false),
      fieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: rec ? 1 : 0,
      notes: `Detected single-taxpayer XML profile format (<${rootTag}>) in ${path2.basename(filePath)}.`
    },
    profiles: rec ? [rec] : []
  };
}
function inspectJsonProfileContent(filePath, content) {
  const trimmed = content.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return null;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  const list = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && Array.isArray(parsed.profiles) ? parsed.profiles : [parsed];
  const mergedFieldMap = {};
  const profiles = [];
  let sampleTin = "";
  let sampleBranch = "";
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const pairs = {};
    for (const [k, v] of Object.entries(item)) {
      if (typeof v === "string" || typeof v === "number") {
        pairs[k] = String(v);
      }
    }
    const fm = extractFieldMap(pairs);
    if (!fm.tin) continue;
    for (const [k, v] of Object.entries(fm)) {
      if (!mergedFieldMap[k] && v) {
        mergedFieldMap[k] = v;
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
      scannedDirectory: path2.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path2.basename(filePath),
      format: "json",
      xmlDeclaration: null,
      containerTag: null,
      entryTag: null,
      usesAttributes: false,
      delimiter: null,
      hasHeader: false,
      lineEnding: detectLineEnding(content),
      indent: "  ",
      tinStyle: detectTinStyle(sampleTin),
      branchStyle: detectBranchStyle(sampleBranch),
      filenamePattern: Array.isArray(parsed) ? "shared_file" : detectFilenamePattern(path2.basename(filePath), false),
      fieldMap: mergedFieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: profiles.length,
      notes: `Detected JSON profile format in ${path2.basename(filePath)}.`
    },
    profiles
  };
}
function inspectKeyValueContent(filePath, content) {
  const lines = content.split(/\r?\n/);
  const pairs = {};
  let eqCount = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith(";") || trimmed.startsWith("[")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      pairs[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
      eqCount++;
    }
  }
  if (eqCount < 2) return null;
  const fieldMap = extractFieldMap(pairs);
  if (!fieldMap.tin) return null;
  const rec = mapPairsToProfileRecord(filePath, pairs, fieldMap);
  const sampleTin = fieldMap.tin ? pairs[fieldMap.tin] ?? "" : "";
  const sampleBranch = fieldMap.branchCode ? pairs[fieldMap.branchCode] ?? "" : "";
  return {
    format: {
      detected: true,
      scannedDirectory: path2.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path2.basename(filePath),
      format: "key_value",
      xmlDeclaration: null,
      containerTag: null,
      entryTag: null,
      usesAttributes: false,
      delimiter: "=",
      hasHeader: false,
      lineEnding: detectLineEnding(content),
      indent: "",
      tinStyle: detectTinStyle(sampleTin),
      branchStyle: detectBranchStyle(sampleBranch),
      filenamePattern: detectFilenamePattern(path2.basename(filePath), false),
      fieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: rec ? 1 : 0,
      notes: `Detected key=value profile file in ${path2.basename(filePath)}.`
    },
    profiles: rec ? [rec] : []
  };
}
function splitDelimitedLine(line, delimiter) {
  const cols = [];
  let cur = "";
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
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}
function inspectDelimitedContent(filePath, content) {
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;
  const headerLine = lines[0];
  const delimiters = ["|", "	", ";", ","];
  let bestDelim = null;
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
  const headerPairs = {};
  headers.forEach((h) => {
    headerPairs[h] = "";
  });
  const fieldMap = extractFieldMap(headerPairs);
  if (!fieldMap.tin) return null;
  const profiles = [];
  let sampleTin = "";
  let sampleBranch = "";
  for (const line of lines.slice(1)) {
    const cols = splitDelimitedLine(line, bestDelim);
    const pairs = {};
    headers.forEach((h, i) => {
      pairs[h] = cols[i] ?? "";
    });
    if (!sampleTin && fieldMap.tin && pairs[fieldMap.tin]) sampleTin = pairs[fieldMap.tin];
    if (!sampleBranch && fieldMap.branchCode && pairs[fieldMap.branchCode]) sampleBranch = pairs[fieldMap.branchCode];
    const rec = mapPairsToProfileRecord(filePath, pairs, fieldMap);
    if (rec) profiles.push(rec);
  }
  return {
    format: {
      detected: true,
      scannedDirectory: path2.dirname(filePath),
      sourcePath: filePath,
      sourceFilename: path2.basename(filePath),
      format: "delimited",
      xmlDeclaration: null,
      containerTag: null,
      entryTag: null,
      usesAttributes: false,
      delimiter: bestDelim,
      hasHeader: true,
      lineEnding: detectLineEnding(content),
      indent: "",
      tinStyle: detectTinStyle(sampleTin),
      branchStyle: detectBranchStyle(sampleBranch),
      filenamePattern: "shared_file",
      fieldMap,
      sampleFilesScanned: 1,
      sampleProfilesFound: profiles.length,
      notes: `Detected delimited (${bestDelim === "	" ? "TSV" : bestDelim}) profile table in ${path2.basename(filePath)}.`
    },
    profiles
  };
}
function emptyDetectedFormat(scannedDirectory, notes) {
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
    lineEnding: "\r\n",
    indent: "  ",
    tinStyle: "hyphenated",
    branchStyle: "5digit",
    filenamePattern: "tin_branch",
    fieldMap: {},
    sampleFilesScanned: 0,
    sampleProfilesFound: 0,
    notes
  };
}
function scanAndAdaptEbirProfiles(directories) {
  const expandedInputs = [];
  for (const raw of directories) {
    const trimmed = (raw || "").trim();
    if (!trimmed || trimmed.includes("\0")) continue;
    expandedInputs.push(trimmed);
    const resolved = path2.resolve(trimmed);
    const base = path2.basename(resolved).toLowerCase();
    if (base === "iaf_rdo_copy" || base === "saves" || base === "savefile" || base === "profile" || base === "profiles") {
      expandedInputs.push(path2.dirname(resolved));
    }
  }
  if (process.platform === "win32") {
    try {
      for (const entry of fs2.readdirSync("C:\\", { withFileTypes: true })) {
        if (entry.isDirectory() && /^ebirforms/i.test(entry.name)) {
          expandedInputs.push(path2.join("C:\\", entry.name));
        }
      }
    } catch {
    }
  }
  const existingDirs = Array.from(
    new Set(
      expandedInputs.map((d) => path2.resolve(d)).filter((d) => {
        try {
          return fs2.existsSync(d) && fs2.statSync(d).isDirectory();
        } catch {
          return false;
        }
      })
    )
  );
  if (existingDirs.length === 0) {
    return {
      format: emptyDetectedFormat(
        directories[0] || "",
        "No eBIRForms directory was found on this machine to scan for profile formats."
      ),
      profiles: []
    };
  }
  let bestFormat = null;
  const allProfiles = [];
  const seenTins = /* @__PURE__ */ new Set();
  const seenFiles = /* @__PURE__ */ new Set();
  let totalFilesScanned = 0;
  for (const dir of existingDirs) {
    const candidates = collectProfileCandidateFiles(dir);
    for (const filePath of candidates) {
      if (seenFiles.has(filePath)) continue;
      seenFiles.add(filePath);
      if (!isRealFile(filePath)) continue;
      totalFilesScanned++;
      let content;
      try {
        content = fs2.readFileSync(filePath, "utf8");
      } catch {
        continue;
      }
      const detected = inspectEbirDivProfileContent(filePath, content) || inspectXmlProfileContent(filePath, content) || inspectJsonProfileContent(filePath, content) || inspectKeyValueContent(filePath, content) || inspectDelimitedContent(filePath, content);
      if (!detected) continue;
      if (!bestFormat || detected.format.format === "ebir_div_xml" && bestFormat.format !== "ebir_div_xml" || detected.format.format === "xml_shared" && bestFormat.format !== "xml_shared" && bestFormat.format !== "ebir_div_xml" || detected.profiles.length > bestFormat.sampleProfilesFound) {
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
        sampleFilesScanned: totalFilesScanned
      },
      profiles: []
    };
  }
  return {
    format: {
      ...bestFormat,
      sampleFilesScanned: totalFilesScanned,
      sampleProfilesFound: allProfiles.length
    },
    profiles: allProfiles
  };
}
function buildAdaptedXmlEntry(profile, fmt) {
  const tag = fmt.entryTag || "profile";
  const eol = fmt.lineEnding;
  const ind = fmt.indent || "  ";
  const orderedKeys = [
    "tin",
    "branchCode",
    "fullName",
    "lastName",
    "firstName",
    "middleName",
    "tradeName",
    "rdoCode",
    "lineOfBusiness",
    "psicCode",
    "streetAddress",
    "barangay",
    "cityMunicipality",
    "province",
    "zipCode",
    "email",
    "contactNumber"
  ];
  const entries = orderedKeys.filter((k) => Boolean(fmt.fieldMap[k])).map((k) => ({ key: fmt.fieldMap[k], val: getProfileFieldValue(profile, k, fmt) }));
  if (fmt.usesAttributes) {
    const attrs = entries.map((e) => `${e.key}="${escapeXml(e.val)}"`).join(" ");
    return `${ind}<${tag} ${attrs} />`;
  }
  const lines = [`${ind}<${tag}>`];
  for (const e of entries) {
    lines.push(`${ind}${ind}<${e.key}>${escapeXml(e.val)}</${e.key}>`);
  }
  lines.push(`${ind}</${tag}>`);
  return lines.join(eol);
}
function writeProfileInAdaptedFormat(profile, fmt) {
  if (!fmt.detected || !fmt.format || !fmt.sourcePath) {
    return {
      ok: false,
      error: "No existing eBIRForms profile format was detected on disk to adapt to."
    };
  }
  const tin9 = normalizeTin(profile.tin);
  if (tin9.length !== 9) {
    return { ok: false, error: "A valid 9-digit TIN is required to write an eBIRForms profile file." };
  }
  try {
    const eol = fmt.lineEnding;
    if (fmt.format === "ebir_div_xml") {
      const targetDir = path2.dirname(fmt.sourcePath);
      const br5 = formatBranchForEbir(profile.branchCode, "5digit");
      let targetPath = path2.join(targetDir, `${tin9}${br5}.xml`);
      try {
        for (const fname of fs2.readdirSync(targetDir)) {
          if (!fname.toLowerCase().endsWith(".xml")) continue;
          const candidate = path2.join(targetDir, fname);
          if (!isRealFile(candidate)) continue;
          const raw = fs2.readFileSync(candidate, "utf8");
          const parsed = inspectEbirDivProfileContent(candidate, raw);
          if (parsed && parsed.profiles[0] && normalizeTin(parsed.profiles[0].tin) === tin9) {
            targetPath = candidate;
            break;
          }
        }
      } catch {
      }
      const exists = fs2.existsSync(targetPath);
      let existingFormType = profile.requiredForms[0] || "";
      if (exists) {
        try {
          const existingRaw = fs2.readFileSync(targetPath, "utf8");
          const ftMatch = /<div>formType=([^<]*?)formType=<\/div>/i.exec(existingRaw);
          if (ftMatch && ftMatch[1]) {
            existingFormType = safeDecodeUriComponent(ftMatch[1]);
          }
        } catch {
        }
      }
      const addrParts = [
        profile.streetAddress,
        profile.barangay,
        profile.cityMunicipality,
        profile.province
      ].map((s) => s.trim()).filter(Boolean).join(", ");
      const fullName = profile.classification.startsWith("Non-Individual") ? profile.fullName.trim() : normalizeEbirIndividualName(profile.fullName);
      const kvPairs = [
        ["fn", fullName],
        ["tin1", tin9.slice(0, 3)],
        ["tin2", tin9.slice(3, 6)],
        ["tin3", tin9.slice(6, 9)],
        ["tin4", br5],
        ["rdo", profile.rdoCode.trim() || "*"],
        ["lob", profile.lineOfBusiness.trim() || "*"],
        ["regAddr", addrParts || "*"],
        ["zip", profile.zipCode.trim() || "*"],
        ["telNo", profile.contactNumber.trim() || "*"],
        ["email", profile.email.trim()],
        ["confirmtin1", tin9.slice(0, 3)],
        ["confirmtin2", tin9.slice(3, 6)],
        ["confirmtin3", tin9.slice(6, 9)],
        ["confirmtin4", br5],
        ["confirmemail", profile.email.trim()]
      ];
      if (existingFormType) {
        kvPairs.push(["formType", existingFormType]);
      }
      const enc = (v) => v === "*" ? "*" : encodeURIComponent(v);
      const decl = fmt.xmlDeclaration || "<?xml version='1.0'?>";
      const divs = kvPairs.map(([k, v]) => `<div>${k}=${enc(v)}${k}=</div>`).join("        ");
      const output = `${decl}        ${divs}                All Rights Reserved BIR 2014.${eol}`;
      fs2.writeFileSync(targetPath, output, "utf8");
      return { ok: true, action: exists ? "updated" : "created", path: targetPath };
    }
    if (fmt.format === "xml_shared" && fmt.containerTag && fmt.entryTag) {
      const content = fs2.readFileSync(fmt.sourcePath, "utf8");
      const newBlock = buildAdaptedXmlEntry(profile, fmt);
      const entryRe = new RegExp(`<${escapeRegex(fmt.entryTag)}(?:\\s[^>]*)?(?:>[\\s\\S]*?<\\/${escapeRegex(fmt.entryTag)}>|\\/>)`, "gi");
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
        fs2.writeFileSync(fmt.sourcePath, updated, "utf8");
        return { ok: true, action: "updated", path: fmt.sourcePath };
      }
      const closeTagRe = new RegExp(`([ \\t]*<\\/${escapeRegex(fmt.containerTag)}>\\s*)$`, "i");
      if (!closeTagRe.test(content)) {
        return { ok: false, error: "Shared XML container closing tag could not be located safely." };
      }
      const appended = content.replace(closeTagRe, `${newBlock}${eol}$1`);
      fs2.writeFileSync(fmt.sourcePath, appended, "utf8");
      return { ok: true, action: "appended", path: fmt.sourcePath };
    }
    if (fmt.format === "xml_single") {
      const targetDir = path2.dirname(fmt.sourcePath);
      const tinFormatted = formatTinForEbir(profile.tin, profile.branchCode, fmt.tinStyle);
      const baseName = fmt.filenamePattern === "tin_branch" ? `${tin9}${formatBranchForEbir(profile.branchCode, "5digit")}.xml` : fmt.filenamePattern === "tin_hyphen" ? `${tinFormatted}.xml` : `profile_${tin9}.xml`;
      const targetPath = path2.join(targetDir, baseName);
      const exists = fs2.existsSync(targetPath);
      const xmlTag = fmt.entryTag || "profile";
      const ind = fmt.indent || "  ";
      const decl = fmt.xmlDeclaration ? `${fmt.xmlDeclaration}${eol}` : `<?xml version="1.0" encoding="UTF-8"?>${eol}`;
      const body = buildAdaptedXmlEntry(profile, { ...fmt, entryTag: xmlTag, indent: "" }).replace(
        new RegExp(`^`, "gm"),
        ""
      );
      const formatted = fmt.usesAttributes ? `${decl}${body.trim()}${eol}` : `${decl}<${xmlTag}>${eol}${Object.entries(fmt.fieldMap).filter(([, tagName]) => Boolean(tagName)).map(([k, tagName]) => `${ind}<${tagName}>${escapeXml(getProfileFieldValue(profile, k, fmt))}</${tagName}>`).join(eol)}${eol}</${xmlTag}>${eol}`;
      fs2.writeFileSync(targetPath, formatted, "utf8");
      return { ok: true, action: exists ? "updated" : "created", path: targetPath };
    }
    if (fmt.format === "json") {
      const raw = JSON.parse(fs2.readFileSync(fmt.sourcePath, "utf8"));
      const obj = {};
      for (const [k, rawKey] of Object.entries(fmt.fieldMap)) {
        if (rawKey) obj[rawKey] = getProfileFieldValue(profile, k, fmt);
      }
      const tinKey = fmt.fieldMap.tin;
      if (Array.isArray(raw)) {
        const idx = raw.findIndex((r) => r && typeof r === "object" && normalizeTin(String(r[tinKey] ?? "")) === tin9);
        if (idx >= 0) {
          raw[idx] = { ...raw[idx], ...obj };
          fs2.writeFileSync(fmt.sourcePath, JSON.stringify(raw, null, 2) + eol, "utf8");
          return { ok: true, action: "updated", path: fmt.sourcePath };
        }
        raw.push(obj);
        fs2.writeFileSync(fmt.sourcePath, JSON.stringify(raw, null, 2) + eol, "utf8");
        return { ok: true, action: "appended", path: fmt.sourcePath };
      }
      return { ok: false, error: "Single-object JSON overwrite requires explicit target path." };
    }
    if (fmt.format === "key_value") {
      const targetDir = path2.dirname(fmt.sourcePath);
      const ext = path2.extname(fmt.sourcePath) || ".cfg";
      const targetPath = path2.join(targetDir, `profile_${tin9}${ext}`);
      const exists = fs2.existsSync(targetPath);
      const lines = Object.entries(fmt.fieldMap).filter(([, rawKey]) => Boolean(rawKey)).map(([k, rawKey]) => `${rawKey}=${getProfileFieldValue(profile, k, fmt)}`);
      fs2.writeFileSync(targetPath, lines.join(eol) + eol, "utf8");
      return { ok: true, action: exists ? "updated" : "created", path: targetPath };
    }
    return { ok: false, error: `Writing format "${fmt.format}" is not supported yet.` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to write profile file." };
  }
}
function removeTaxpayerFromStructuredFile(filePath, targetTin9) {
  if (targetTin9.length !== 9) {
    return { handled: false, removedCount: 0, remainingEntries: 0, updatedContent: "" };
  }
  const content = fs2.readFileSync(filePath, "utf8");
  const trimmed = content.trim();
  const eol = detectLineEnding(content);
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      const filterArr = (arr) => {
        let removedCount = 0;
        const kept = arr.filter((item) => {
          if (!item || typeof item !== "object") return true;
          const fm = extractFieldMap(
            Object.fromEntries(
              Object.entries(item).map(([k, v]) => [k, String(v ?? "")])
            )
          );
          if (fm.tin && normalizeTin(String(item[fm.tin] ?? "")) === targetTin9) {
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
            updatedContent: JSON.stringify(kept, null, 2) + eol
          };
        }
      } else if (parsed && typeof parsed === "object" && Array.isArray(parsed.profiles)) {
        const obj = parsed;
        const { removedCount, kept } = filterArr(obj.profiles);
        if (removedCount > 0) {
          return {
            handled: true,
            removedCount,
            remainingEntries: kept.length,
            updatedContent: JSON.stringify({ ...obj, profiles: kept }, null, 2) + eol
          };
        }
      }
    } catch {
    }
  }
  const lines = content.split(/\r?\n/);
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length >= 2) {
    const header = nonEmpty[0];
    const delim = ["|", "	", ";", ","].sort(
      (a, b) => header.split(b).length - header.split(a).length
    )[0];
    if (header.split(delim).length >= 2) {
      const headers = splitDelimitedLine(header, delim);
      const fm = extractFieldMap(Object.fromEntries(headers.map((h) => [h, ""])));
      const tinIdx = fm.tin ? headers.indexOf(fm.tin) : -1;
      if (tinIdx >= 0) {
        let removedCount = 0;
        const keptLines = [nonEmpty[0]];
        for (const row of nonEmpty.slice(1)) {
          const cols = splitDelimitedLine(row, delim);
          if (normalizeTin(cols[tinIdx] ?? "") === targetTin9) {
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
            updatedContent: keptLines.join(eol) + eol
          };
        }
      }
    }
  }
  return { handled: false, removedCount: 0, remainingEntries: 0, updatedContent: content };
}

// server/ebirCleanup.ts
var MAX_SCAN_DEPTH2 = 3;
var MAX_SCAN_FILES2 = 2e3;
var MAX_FILE_READ_BYTES = 5 * 1024 * 1024;
var PROFILE_DIR_NAMES2 = /* @__PURE__ */ new Set(["profile", "profiles", "taxpayer", "taxpayers"]);
var SUPPORTED_EXTENSIONS = /* @__PURE__ */ new Set([
  ".xml",
  ".ebir",
  ".json",
  ".ini",
  ".properties",
  ".csv",
  ".tsv",
  ".dat",
  ".cfg",
  ".txt"
]);
var SHARED_RECORD_TAGS = [
  "TaxpayerProfile",
  "taxpayerProfile",
  "taxpayer_profile",
  "profile",
  "Profile",
  "taxpayer",
  "Taxpayer",
  "record",
  "Record",
  "item",
  "Item",
  "row",
  "Row"
];
function isRealRegularFile(filePath) {
  try {
    const stat = fs3.lstatSync(filePath);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}
function isVirtualSourcePath(sourcePath) {
  if (!sourcePath) return true;
  const lower = sourcePath.toLowerCase();
  return lower.startsWith("manual://") || lower.startsWith("uploaded://") || lower.includes("\0");
}
function buildTinRegex(tin9) {
  const a = tin9.slice(0, 3);
  const b = tin9.slice(3, 6);
  const c = tin9.slice(6, 9);
  return new RegExp(
    `(?<!\\d)${a}[-\\s]?${b}[-\\s]?${c}(?:[-\\s]?\\d{3,5})?(?!\\d)`,
    "i"
  );
}
function filenameMatchesTin(filename, tin9) {
  if (tin9.length !== 9) return false;
  return buildTinRegex(tin9).test(filename);
}
function extractTinsFromText(content) {
  const found = /* @__PURE__ */ new Set();
  const tagRegex = /<[^>\s/]*(?:tin|TIN)[^>\s/]*>([^<]{9,24})<\/[^>\s]*>|(?:tin|TIN|txtTIN)\s*=\s*["']([^"']{9,24})["']/gi;
  let m;
  while ((m = tagRegex.exec(content)) !== null) {
    const raw = (m[1] ?? m[2] ?? "").trim();
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 9 && digits.length <= 14) {
      const tin9 = digits.slice(0, 9);
      if (tin9 !== "000000000") {
        found.add(tin9);
      }
    }
  }
  const t1 = /<div>(?:confirm)?tin1=(\d{3})(?:confirm)?tin1=<\/div>/i.exec(content)?.[1];
  const t2 = /<div>(?:confirm)?tin2=(\d{3})(?:confirm)?tin2=<\/div>/i.exec(content)?.[1];
  const t3 = /<div>(?:confirm)?tin3=(\d{3})(?:confirm)?tin3=<\/div>/i.exec(content)?.[1];
  if (t1 && t2 && t3) {
    const combined = `${t1}${t2}${t3}`;
    if (combined !== "000000000") {
      found.add(combined);
    }
  }
  return Array.from(found);
}
function removeTaxpayerEntriesFromSharedXml(content, targetTin9) {
  if (targetTin9.length !== 9) {
    return { isSharedContainer: false, removedCount: 0, updatedContent: content, remainingEntries: 0 };
  }
  for (const tag of SHARED_RECORD_TAGS) {
    const blockRegex = new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${tag}>`, "gi");
    const matches = content.match(blockRegex);
    if (!matches || matches.length < 2) continue;
    const blocksWithTin = matches.filter((b) => extractTinsFromText(b).length > 0);
    if (blocksWithTin.length < 2) continue;
    let removedCount = 0;
    let remainingEntries = 0;
    const updatedContent = content.replace(blockRegex, (block) => {
      const blockTins = extractTinsFromText(block);
      if (blockTins.includes(targetTin9)) {
        const others = blockTins.filter((t) => t !== targetTin9);
        if (others.length === 0) {
          removedCount++;
          return "";
        }
      }
      remainingEntries++;
      return block;
    });
    if (removedCount > 0) {
      const cleaned = updatedContent.replace(/\r?\n[ \t]*\r?\n([ \t]*\r?\n)+/g, "\n");
      return {
        isSharedContainer: true,
        removedCount,
        updatedContent: cleaned,
        remainingEntries
      };
    }
  }
  return { isSharedContainer: false, removedCount: 0, updatedContent: content, remainingEntries: 0 };
}
function isProfileDirectoryOrFilename(fullPath) {
  const parts = fullPath.split(/[\\/]/).map((p) => p.toLowerCase());
  const base = parts[parts.length - 1] ?? "";
  if (base.includes("profile") || base.includes("taxpayer")) return true;
  return parts.slice(0, -1).some((p) => PROFILE_DIR_NAMES2.has(p));
}
function collectCandidateFiles(rootDir, depth = 0, out = []) {
  if (depth > MAX_SCAN_DEPTH2 || out.length >= MAX_SCAN_FILES2) return out;
  let entries;
  try {
    entries = fs3.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (out.length >= MAX_SCAN_FILES2) break;
    if (entry.isSymbolicLink()) continue;
    const full = path3.resolve(rootDir, entry.name);
    if (!full.startsWith(rootDir + path3.sep)) continue;
    if (entry.isDirectory()) {
      collectCandidateFiles(full, depth + 1, out);
    } else if (entry.isFile()) {
      const ext = path3.extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        out.push(full);
      }
    }
  }
  return out;
}
function findMatchingEbirFiles(opts) {
  const tin9 = normalizeTin(opts.tin);
  const hasValidTin = tin9.length === 9;
  const matchedMap = /* @__PURE__ */ new Map();
  let skippedProtectedCount = 0;
  const primaryDir = (opts.ebirDirectory || "").trim();
  const primaryExists = Boolean(primaryDir) && !primaryDir.includes("\0") && fs3.existsSync(path3.resolve(primaryDir)) && (() => {
    try {
      return fs3.statSync(path3.resolve(primaryDir)).isDirectory();
    } catch {
      return false;
    }
  })();
  for (const rawSource of opts.recordedSourcePaths) {
    if (isVirtualSourcePath(rawSource)) continue;
    const resolved = path3.resolve(rawSource);
    if (!isRealRegularFile(resolved)) continue;
    const ext = path3.extname(resolved).toLowerCase();
    if (!ext || !SUPPORTED_EXTENSIONS.has(ext)) continue;
    try {
      const stat = fs3.statSync(resolved);
      if (stat.size <= MAX_FILE_READ_BYTES) {
        const content = fs3.readFileSync(resolved, "utf8");
        const tins = extractTinsFromText(content);
        if (tins.some((t) => opts.protectedTins.has(t))) {
          skippedProtectedCount++;
          continue;
        }
        if (hasValidTin && tins.length > 0 && !tins.includes(tin9)) {
          continue;
        }
      }
      matchedMap.set(resolved, {
        path: resolved,
        filename: path3.basename(resolved),
        kind: isProfileDirectoryOrFilename(resolved) ? "profile_file" : "return_xml",
        sizeBytes: stat.size,
        matchedBy: "source_path"
      });
    } catch {
    }
  }
  const dirsToScan = /* @__PURE__ */ new Set();
  if (primaryExists) dirsToScan.add(path3.resolve(primaryDir));
  for (const cand of opts.candidateDirectories) {
    if (!cand || cand.includes("\0")) continue;
    const resolved = path3.resolve(cand);
    try {
      if (fs3.existsSync(resolved) && fs3.statSync(resolved).isDirectory()) {
        dirsToScan.add(resolved);
      }
    } catch {
    }
  }
  let anyDirExists = primaryExists || dirsToScan.size > 0;
  if (hasValidTin && dirsToScan.size > 0) {
    for (const dir of dirsToScan) {
      const files = collectCandidateFiles(dir);
      for (const fullPath of files) {
        if (matchedMap.has(fullPath)) continue;
        if (!isRealRegularFile(fullPath)) continue;
        let stat;
        try {
          stat = fs3.statSync(fullPath);
        } catch {
          continue;
        }
        if (stat.size > MAX_FILE_READ_BYTES) continue;
        const baseName = path3.basename(fullPath);
        const nameHit = filenameMatchesTin(baseName, tin9);
        const isProfileFile = isProfileDirectoryOrFilename(fullPath);
        const ext = path3.extname(baseName).toLowerCase();
        if (!nameHit && !isProfileFile && ext !== ".xml" && ext !== ".ebir") {
          continue;
        }
        let content;
        try {
          content = fs3.readFileSync(fullPath, "utf8");
        } catch {
          continue;
        }
        const tinsInFile = extractTinsFromText(content);
        const contentHit = tinsInFile.includes(tin9) || buildTinRegex(tin9).test(content);
        if (!nameHit && !contentHit) continue;
        if (isProfileFile || tinsInFile.length > 1) {
          const sharedCheck = removeTaxpayerEntriesFromSharedXml(content, tin9);
          if (sharedCheck.isSharedContainer && sharedCheck.removedCount > 0) {
            matchedMap.set(fullPath, {
              path: fullPath,
              filename: baseName,
              kind: "profile_entry",
              sizeBytes: stat.size,
              matchedBy: "profile_entry_xml"
            });
            continue;
          }
          const structCheck = removeTaxpayerFromStructuredFile(fullPath, tin9);
          if (structCheck.handled && structCheck.removedCount > 0 && structCheck.remainingEntries > 0) {
            matchedMap.set(fullPath, {
              path: fullPath,
              filename: baseName,
              kind: "profile_entry",
              sizeBytes: stat.size,
              matchedBy: "profile_entry_xml"
            });
            continue;
          }
        }
        const otherTins = tinsInFile.filter((t) => t !== tin9);
        if (otherTins.some((t) => opts.protectedTins.has(t))) {
          skippedProtectedCount++;
          continue;
        }
        if (otherTins.length > 0) {
          skippedProtectedCount++;
          continue;
        }
        matchedMap.set(fullPath, {
          path: fullPath,
          filename: baseName,
          kind: isProfileFile ? "profile_file" : "return_xml",
          sizeBytes: stat.size,
          matchedBy: "tin_match"
        });
      }
    }
  }
  return {
    ebirDirectoryExists: anyDirExists,
    files: Array.from(matchedMap.values()).sort((a, b) => a.path.localeCompare(b.path)),
    skippedProtectedCount
  };
}
function executeEbirCleanup(matchedFiles, tin) {
  const tin9 = normalizeTin(tin);
  let ebirFilesDeleted = 0;
  let ebirEntriesRemoved = 0;
  const deletedPaths = [];
  const updatedPaths = [];
  const failedPaths = [];
  for (const file of matchedFiles) {
    if (!isRealRegularFile(file.path)) {
      failedPaths.push({ path: file.path, error: "File no longer exists or is not a regular file." });
      continue;
    }
    try {
      if (file.kind === "profile_entry" && tin9.length === 9) {
        const content = fs3.readFileSync(file.path, "utf8");
        const result = removeTaxpayerEntriesFromSharedXml(content, tin9);
        if (result.isSharedContainer && result.removedCount > 0) {
          if (result.remainingEntries === 0) {
            fs3.unlinkSync(file.path);
            ebirFilesDeleted++;
            ebirEntriesRemoved += result.removedCount;
            deletedPaths.push(file.path);
          } else {
            fs3.writeFileSync(file.path, result.updatedContent, "utf8");
            ebirEntriesRemoved += result.removedCount;
            updatedPaths.push(file.path);
          }
          continue;
        }
        const structResult = removeTaxpayerFromStructuredFile(file.path, tin9);
        if (structResult.handled && structResult.removedCount > 0) {
          if (structResult.remainingEntries === 0) {
            fs3.unlinkSync(file.path);
            ebirFilesDeleted++;
            ebirEntriesRemoved += structResult.removedCount;
            deletedPaths.push(file.path);
          } else {
            fs3.writeFileSync(file.path, structResult.updatedContent, "utf8");
            ebirEntriesRemoved += structResult.removedCount;
            updatedPaths.push(file.path);
          }
          continue;
        }
        failedPaths.push({
          path: file.path,
          error: "Shared profile file structure could not be safely edited."
        });
        continue;
      }
      fs3.unlinkSync(file.path);
      ebirFilesDeleted++;
      deletedPaths.push(file.path);
    } catch (err) {
      failedPaths.push({
        path: file.path,
        error: err instanceof Error ? err.message : "Unable to delete file."
      });
    }
  }
  return {
    ebirFilesDeleted,
    ebirEntriesRemoved,
    deletedPaths,
    updatedPaths,
    failedPaths
  };
}

// server/db.ts
var DEFAULT_DATA_DIR = process.env.RJSP_BIR_DATA_DIR ? path4.resolve(process.env.RJSP_BIR_DATA_DIR) : path4.resolve(process.cwd(), "data");
var DB_PATH = path4.join(DEFAULT_DATA_DIR, "rjsp-bir.sqlite");
var dbInstance = null;
function ensureDir(dir) {
  if (!fs4.existsSync(dir)) {
    fs4.mkdirSync(dir, { recursive: true });
  }
}
function tableHasColumn(db, table, column) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  return cols.some((c) => c.name === column);
}
function tableExists(db, table) {
  const row = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`).get(table);
  return Boolean(row);
}
function getDb() {
  if (dbInstance) return dbInstance;
  ensureDir(DEFAULT_DATA_DIR);
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  initializeSchema(db);
  dbInstance = db;
  return db;
}
function createBlankProfileRow(db, partial) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const defaultDir = partial?.ebirDirectory !== void 0 ? partial.ebirDirectory.trim() : fs4.existsSync("C:\\eBIRForms") ? "C:\\eBIRForms" : "";
  const requiredForms = Array.isArray(partial?.requiredForms) ? Array.from(new Set(partial.requiredForms.map((c) => normalizeFormCode(String(c))).filter(Boolean))) : [];
  let tin = partial?.tin ? formatTin(String(partial.tin)) : "";
  if (tin === "Not set") tin = "";
  const branchCode = partial?.branchCode ? String(partial.branchCode).replace(/\D/g, "").padStart(5, "0").slice(0, 5) : "00000";
  const result = db.prepare(`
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
    `).run(
    String(partial?.classification ?? "Individual - Self-Employed / Professional").startsWith("Non-Individual") ? (partial?.fullName ?? "").trim() : normalizeEbirIndividualName(partial?.fullName ?? ""),
    (partial?.tradeName ?? "").trim(),
    tin,
    branchCode,
    (partial?.rdoCode ?? "").trim(),
    (partial?.rdoName ?? "").trim(),
    partial?.classification ?? "Individual - Self-Employed / Professional",
    partial?.taxRegime ?? "8_percent",
    partial?.vatStatus ?? "Non-VAT (8% Option)",
    (partial?.lineOfBusiness ?? "").trim(),
    (partial?.psicCode ?? "").trim(),
    (partial?.registrationDate ?? "").trim(),
    (partial?.streetAddress ?? "").trim(),
    (partial?.barangay ?? "").trim(),
    (partial?.cityMunicipality ?? "").trim(),
    (partial?.province ?? "").trim(),
    (partial?.zipCode ?? "").trim(),
    (partial?.email ?? "").trim(),
    (partial?.contactNumber ?? "").trim(),
    JSON.stringify(requiredForms),
    defaultDir,
    partial?.autoSyncEnabled === false ? 0 : 1,
    partial?.matchTinOnSync === false ? 0 : 1,
    now
  );
  return Number(result.lastInsertRowid);
}
function initializeSchema(db) {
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

    DROP TABLE IF EXISTS savings_entries;
    DROP TABLE IF EXISTS savings_targets;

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
  if (!tableHasColumn(db, "filed_returns", "profile_id")) {
    db.exec("PRAGMA foreign_keys = OFF;");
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
    db.exec("PRAGMA foreign_keys = ON;");
  }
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
  const attSchema = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'return_attachments'`).get();
  if (attSchema?.sql && attSchema.sql.includes("filed_returns_legacy")) {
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
  if (!tableHasColumn(db, "scan_logs", "profile_id")) {
    db.exec(`ALTER TABLE scan_logs ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1;`);
  }
  const profileCountRow = db.prepare("SELECT COUNT(*) as cnt FROM profiles").get();
  if (Number(profileCountRow.cnt) === 0) {
    if (tableExists(db, "taxpayer_profile")) {
      const legacy = db.prepare("SELECT * FROM taxpayer_profile WHERE id = 1").get();
      const legacyName = String(legacy?.full_name ?? "").trim();
      const legacyTin = String(legacy?.tin ?? "").trim();
      if (legacy && (legacyName || legacyTin)) {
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
          legacyName,
          String(legacy.trade_name ?? ""),
          legacyTin,
          String(legacy.branch_code ?? "00000"),
          String(legacy.rdo_code ?? ""),
          String(legacy.rdo_name ?? ""),
          String(legacy.classification ?? "Individual - Self-Employed / Professional"),
          String(legacy.tax_regime ?? "8_percent"),
          String(legacy.vat_status ?? "Non-VAT (8% Option)"),
          String(legacy.line_of_business ?? ""),
          String(legacy.psic_code ?? ""),
          String(legacy.registration_date ?? ""),
          String(legacy.street_address ?? ""),
          String(legacy.barangay ?? ""),
          String(legacy.city_municipality ?? ""),
          String(legacy.province ?? ""),
          String(legacy.zip_code ?? ""),
          String(legacy.email ?? ""),
          String(legacy.contact_number ?? ""),
          String(legacy.required_forms_json ?? "[]"),
          String(legacy.ebir_directory ?? ""),
          Number(legacy.auto_sync_enabled ?? 1),
          Number(legacy.match_tin_on_sync ?? 1),
          String(legacy.updated_at ?? (/* @__PURE__ */ new Date()).toISOString())
        );
        setMeta("active_profile_id", "1", db);
      }
    } else {
      setMeta("initialized_at", (/* @__PURE__ */ new Date()).toISOString(), db);
    }
  }
  const emptyRows = db.prepare("SELECT id FROM profiles WHERE trim(full_name) = '' AND trim(tin) = ''").all();
  for (const row of emptyRows) {
    const hasReturns = Number(
      db.prepare("SELECT COUNT(*) as cnt FROM filed_returns WHERE profile_id = ?").get(row.id).cnt
    );
    const hasAtts = Number(
      db.prepare("SELECT COUNT(*) as cnt FROM return_attachments WHERE profile_id = ?").get(row.id).cnt
    );
    if (hasReturns === 0 && hasAtts === 0) {
      db.prepare("DELETE FROM scan_logs WHERE profile_id = ?").run(row.id);
      db.prepare("DELETE FROM profiles WHERE id = ?").run(row.id);
    }
  }
  const activeRaw = getMeta("active_profile_id", db);
  const activeId = Number(activeRaw);
  const activeRow = Number.isFinite(activeId) && activeId > 0 ? db.prepare("SELECT id FROM profiles WHERE id = ?").get(activeId) : void 0;
  if (!activeRow) {
    const first = db.prepare("SELECT id FROM profiles ORDER BY id ASC LIMIT 1").get();
    setMeta("active_profile_id", first ? String(first.id) : "0", db);
  }
  const existingSettings = getMeta("settings_json", db);
  if (!existingSettings) {
    const defaults = {
      accentTheme: "emerald",
      compactTables: false,
      autoWatchIntervalSec: 30,
      fiscalYearFilter: "all",
      currencySymbol: "\u20B1",
      deadlineNotificationsEnabled: true,
      launchOnStartup: true,
      minimizeToTray: true
    };
    setMeta("settings_json", JSON.stringify(defaults), db);
  }
}
function getMeta(key, db = getDb()) {
  const row = db.prepare("SELECT value FROM app_meta WHERE key = ?").get(key);
  return row ? row.value : null;
}
function setMeta(key, value, db = getDb()) {
  db.prepare(`
    INSERT INTO app_meta (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}
function getActiveProfileId(db = getDb()) {
  const raw = Number(getMeta("active_profile_id", db));
  if (Number.isFinite(raw) && raw > 0) {
    const row = db.prepare("SELECT id FROM profiles WHERE id = ?").get(raw);
    if (row) return row.id;
  }
  const first = db.prepare("SELECT id FROM profiles ORDER BY id ASC LIMIT 1").get();
  if (first) {
    setMeta("active_profile_id", String(first.id), db);
    return first.id;
  }
  return 0;
}
function setActiveProfileId(id) {
  const db = getDb();
  const row = db.prepare("SELECT id FROM profiles WHERE id = ?").get(id);
  if (!row) return false;
  setMeta("active_profile_id", String(row.id), db);
  return true;
}
function getSettings() {
  const raw = getMeta("settings_json");
  const defaults = {
    accentTheme: "emerald",
    compactTables: false,
    autoWatchIntervalSec: 30,
    fiscalYearFilter: "all",
    currencySymbol: "\u20B1",
    deadlineNotificationsEnabled: true,
    launchOnStartup: true,
    minimizeToTray: true
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw);
    const allowedThemes = ["emerald", "steel", "amber", "slate"];
    return {
      accentTheme: parsed.accentTheme && allowedThemes.includes(parsed.accentTheme) ? parsed.accentTheme : "emerald",
      compactTables: Boolean(parsed.compactTables),
      autoWatchIntervalSec: Number.isFinite(parsed.autoWatchIntervalSec) ? Math.max(10, Math.min(300, Number(parsed.autoWatchIntervalSec))) : 30,
      fiscalYearFilter: parsed.fiscalYearFilter === "all" || typeof parsed.fiscalYearFilter === "number" ? parsed.fiscalYearFilter : "all",
      currencySymbol: typeof parsed.currencySymbol === "string" && parsed.currencySymbol.trim() ? parsed.currencySymbol.trim().slice(0, 4) : "\u20B1",
      deadlineNotificationsEnabled: parsed.deadlineNotificationsEnabled !== void 0 ? Boolean(parsed.deadlineNotificationsEnabled) : true,
      launchOnStartup: parsed.launchOnStartup !== void 0 ? Boolean(parsed.launchOnStartup) : true,
      minimizeToTray: parsed.minimizeToTray !== void 0 ? Boolean(parsed.minimizeToTray) : true
    };
  } catch {
    return defaults;
  }
}
function saveSettings(next) {
  const current = getSettings();
  const cleanNext = Object.fromEntries(
    Object.entries(next).filter(([, value]) => value !== void 0)
  );
  const merged = { ...current, ...cleanNext };
  setMeta("settings_json", JSON.stringify(merged));
  return getSettings();
}
function mapProfileRow(row) {
  let requiredForms = [];
  try {
    const parsed = JSON.parse(String(row.required_forms_json || "[]"));
    if (Array.isArray(parsed)) {
      requiredForms = parsed.map((c) => normalizeFormCode(String(c))).filter(Boolean);
    }
  } catch {
    requiredForms = [];
  }
  return {
    id: Number(row.id),
    fullName: String(row.full_name ?? ""),
    tradeName: String(row.trade_name ?? ""),
    tin: String(row.tin ?? ""),
    branchCode: String(row.branch_code ?? "00000"),
    rdoCode: String(row.rdo_code ?? ""),
    rdoName: String(row.rdo_name ?? ""),
    classification: String(row.classification),
    taxRegime: String(row.tax_regime),
    vatStatus: String(row.vat_status),
    lineOfBusiness: String(row.line_of_business ?? ""),
    psicCode: String(row.psic_code ?? ""),
    registrationDate: String(row.registration_date ?? ""),
    streetAddress: String(row.street_address ?? ""),
    barangay: String(row.barangay ?? ""),
    cityMunicipality: String(row.city_municipality ?? ""),
    province: String(row.province ?? ""),
    zipCode: String(row.zip_code ?? ""),
    email: String(row.email ?? ""),
    contactNumber: String(row.contact_number ?? ""),
    requiredForms,
    ebirDirectory: String(row.ebir_directory ?? ""),
    autoSyncEnabled: Boolean(row.auto_sync_enabled),
    matchTinOnSync: Boolean(row.match_tin_on_sync),
    updatedAt: String(row.updated_at ?? "")
  };
}
function listProfiles() {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM profiles ORDER BY id ASC").all();
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: String(r.full_name ?? ""),
    tradeName: String(r.trade_name ?? ""),
    tin: String(r.tin ?? ""),
    branchCode: String(r.branch_code ?? "00000"),
    rdoCode: String(r.rdo_code ?? ""),
    rdoName: String(r.rdo_name ?? ""),
    updatedAt: String(r.updated_at ?? "")
  }));
}
function buildEmptyDefaultProfile(db) {
  const storedDir = getMeta("default_ebir_directory", db);
  const defaultDir = storedDir !== null ? storedDir : fs4.existsSync("C:\\eBIRForms") ? "C:\\eBIRForms" : "";
  return {
    id: 0,
    fullName: "",
    tradeName: "",
    tin: "",
    branchCode: "00000",
    rdoCode: "",
    rdoName: "",
    classification: "Individual - Self-Employed / Professional",
    taxRegime: "8_percent",
    vatStatus: "Non-VAT (8% Option)",
    lineOfBusiness: "",
    psicCode: "",
    registrationDate: "",
    streetAddress: "",
    barangay: "",
    cityMunicipality: "",
    province: "",
    zipCode: "",
    email: "",
    contactNumber: "",
    requiredForms: [],
    ebirDirectory: defaultDir,
    autoSyncEnabled: true,
    matchTinOnSync: true,
    updatedAt: ""
  };
}
function getProfile(profileId) {
  const db = getDb();
  const id = profileId ?? getActiveProfileId(db);
  if (id > 0) {
    const row = db.prepare("SELECT * FROM profiles WHERE id = ?").get(id);
    if (row) return mapProfileRow(row);
  }
  const fallbackId = getActiveProfileId(db);
  if (fallbackId > 0) {
    const fallbackRow = db.prepare("SELECT * FROM profiles WHERE id = ?").get(fallbackId);
    if (fallbackRow) return mapProfileRow(fallbackRow);
  }
  return buildEmptyDefaultProfile(db);
}
function createProfile(partial) {
  const db = getDb();
  const id = createBlankProfileRow(db, partial);
  setMeta("active_profile_id", String(id), db);
  return getProfile(id);
}
function getOtherProfileTins(db, excludeProfileId) {
  const rows = db.prepare("SELECT tin FROM profiles WHERE id != ?").all(excludeProfileId);
  const set = /* @__PURE__ */ new Set();
  for (const r of rows) {
    const tin9 = normalizeTin(String(r.tin ?? ""));
    if (tin9.length === 9) set.add(tin9);
  }
  return set;
}
function getProfileDeletePreview(id, candidateDirectories = []) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM profiles WHERE id = ?").get(id);
  if (!row) return null;
  const profile = mapProfileRow(row);
  const totalProfiles = Number(
    db.prepare("SELECT COUNT(*) as cnt FROM profiles").get().cnt
  );
  const filedCountRow = db.prepare("SELECT COUNT(*) as cnt FROM filed_returns WHERE profile_id = ?").get(id);
  const logsCountRow = db.prepare("SELECT COUNT(*) as cnt FROM scan_logs WHERE profile_id = ?").get(id);
  const attachmentRows = db.prepare("SELECT id, filename, size_bytes, storage_name FROM return_attachments WHERE profile_id = ?").all(id);
  const sourcePathRows = db.prepare("SELECT source_path FROM filed_returns WHERE profile_id = ?").all(id);
  const protectedTins = getOtherProfileTins(db, id);
  const matched = findMatchingEbirFiles({
    tin: profile.tin,
    ebirDirectory: profile.ebirDirectory,
    candidateDirectories,
    recordedSourcePaths: sourcePathRows.map((r) => String(r.source_path ?? "")),
    protectedTins
  });
  const tin9 = normalizeTin(profile.tin);
  const hasValidTin = tin9.length === 9;
  let note;
  if (!hasValidTin) {
    note = "No 9-digit TIN is saved for this profile. Only exact recorded return file paths (if present on disk) will be matched; eBIRForms folders will not be scanned by TIN.";
  } else if (!matched.ebirDirectoryExists) {
    note = "No eBIRForms directory was found on this machine, so no external eBIRForms profile or XML files can be removed here.";
  } else if (matched.files.length === 0) {
    note = "eBIRForms directory was scanned, and no profile entries or XML files matched this taxpayer TIN.";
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
      scanLogs: Number(logsCountRow.cnt)
    },
    attachmentFiles: attachmentRows.map((a) => ({
      id: String(a.id),
      filename: String(a.filename),
      sizeBytes: Number(a.size_bytes),
      existsOnDisk: attachmentFileExists(String(a.storage_name))
    })),
    ebirFiles: matched.files,
    skippedProtectedCount: matched.skippedProtectedCount,
    note
  };
}
function deleteProfile(id, options = {}) {
  const db = getDb();
  const existingRow = db.prepare("SELECT * FROM profiles WHERE id = ?").get(id);
  if (!existingRow) return null;
  const profile = mapProfileRow(existingRow);
  const sourcePathRows = db.prepare("SELECT source_path FROM filed_returns WHERE profile_id = ?").all(id);
  const protectedTins = getOtherProfileTins(db, id);
  const matched = findMatchingEbirFiles({
    tin: profile.tin,
    ebirDirectory: profile.ebirDirectory,
    candidateDirectories: options.candidateDirectories ?? [],
    recordedSourcePaths: sourcePathRows.map((r) => String(r.source_path ?? "")),
    protectedTins
  });
  const attachments = db.prepare("SELECT storage_name FROM return_attachments WHERE profile_id = ?").all(id);
  let attachmentsDeleted = 0;
  const failedPaths = [];
  for (const att of attachments) {
    if (attachmentFileExists(att.storage_name)) {
      const ok = deleteAttachmentFile(att.storage_name);
      if (ok) attachmentsDeleted++;
      else failedPaths.push({ path: att.storage_name, error: "Failed to delete attachment file." });
    }
  }
  const attDelRes = db.prepare("DELETE FROM return_attachments WHERE profile_id = ?").run(id);
  const retDelRes = db.prepare("DELETE FROM filed_returns WHERE profile_id = ?").run(id);
  const logDelRes = db.prepare("DELETE FROM scan_logs WHERE profile_id = ?").run(id);
  db.prepare("DELETE FROM profiles WHERE id = ?").run(id);
  let ebirFilesDeleted = 0;
  let ebirEntriesRemoved = 0;
  const deletedPaths = [];
  const updatedPaths = [];
  if (options.deleteEbirFiles && matched.files.length > 0) {
    const cleanup = executeEbirCleanup(matched.files, profile.tin);
    ebirFilesDeleted = cleanup.ebirFilesDeleted;
    ebirEntriesRemoved = cleanup.ebirEntriesRemoved;
    deletedPaths.push(...cleanup.deletedPaths);
    updatedPaths.push(...cleanup.updatedPaths);
    failedPaths.push(...cleanup.failedPaths);
  }
  const remaining = db.prepare("SELECT id FROM profiles ORDER BY id ASC LIMIT 1").get();
  if (remaining) {
    setMeta("active_profile_id", String(remaining.id), db);
  } else {
    setMeta("active_profile_id", "0", db);
  }
  return {
    deletedProfileId: id,
    deletedProfileName: profile.fullName || (profile.tin ? `TIN ${profile.tin}` : "Taxpayer Profile"),
    dbDeleted: {
      filedReturns: Number(retDelRes.changes),
      attachments: Number(attDelRes.changes),
      scanLogs: Number(logDelRes.changes)
    },
    attachmentsDeleted,
    ebirFilesDeleted,
    ebirEntriesRemoved,
    deletedPaths,
    updatedPaths,
    failedPaths,
    ebirDirectoryExists: matched.ebirDirectoryExists,
    isResetToBlank: false
  };
}
function updateProfile(patch, profileId) {
  const db = getDb();
  let targetId = profileId ?? getActiveProfileId(db);
  const cleanPatch = Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== void 0)
  );
  if (targetId <= 0) {
    const hasIdentity = Boolean(
      typeof cleanPatch.fullName === "string" && cleanPatch.fullName.trim() || typeof cleanPatch.tin === "string" && cleanPatch.tin.trim()
    );
    if (!hasIdentity) {
      if (typeof cleanPatch.ebirDirectory === "string") {
        setMeta("default_ebir_directory", cleanPatch.ebirDirectory.trim(), db);
      }
      return {
        ...buildEmptyDefaultProfile(db),
        ...cleanPatch,
        id: 0
      };
    }
    targetId = createBlankProfileRow(db, cleanPatch);
    setMeta("active_profile_id", String(targetId), db);
    return getProfile(targetId);
  }
  const current = getProfile(targetId);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const merged = {
    ...current,
    ...cleanPatch,
    id: targetId,
    requiredForms: Array.isArray(cleanPatch.requiredForms) ? Array.from(new Set(cleanPatch.requiredForms.map((c) => normalizeFormCode(String(c))).filter(Boolean))) : current.requiredForms,
    tin: cleanPatch.tin !== void 0 ? formatTin(String(cleanPatch.tin)) : current.tin,
    branchCode: cleanPatch.branchCode !== void 0 ? String(cleanPatch.branchCode).replace(/\D/g, "").padStart(5, "0").slice(0, 5) : current.branchCode,
    updatedAt: now
  };
  if (merged.tin === "Not set") merged.tin = "";
  const str = (v) => typeof v === "string" ? v.trim() : "";
  const classification = str(merged.classification) || current.classification;
  const fullName = str(merged.fullName);
  db.prepare(`
    UPDATE profiles SET
      full_name = ?, trade_name = ?, tin = ?, branch_code = ?, rdo_code = ?, rdo_name = ?,
      classification = ?, tax_regime = ?, vat_status = ?, line_of_business = ?, psic_code = ?,
      registration_date = ?, street_address = ?, barangay = ?, city_municipality = ?,
      province = ?, zip_code = ?, email = ?, contact_number = ?, required_forms_json = ?,
      ebir_directory = ?, auto_sync_enabled = ?, match_tin_on_sync = ?, updated_at = ?
    WHERE id = ?
  `).run(
    classification.startsWith("Non-Individual") ? fullName : normalizeEbirIndividualName(fullName),
    str(merged.tradeName),
    str(merged.tin),
    str(merged.branchCode) || "00000",
    str(merged.rdoCode),
    str(merged.rdoName),
    classification,
    merged.taxRegime || current.taxRegime,
    merged.vatStatus || current.vatStatus,
    str(merged.lineOfBusiness),
    str(merged.psicCode),
    str(merged.registrationDate),
    str(merged.streetAddress),
    str(merged.barangay),
    str(merged.cityMunicipality),
    str(merged.province),
    str(merged.zipCode),
    str(merged.email),
    str(merged.contactNumber),
    JSON.stringify(merged.requiredForms),
    str(merged.ebirDirectory),
    merged.autoSyncEnabled ? 1 : 0,
    merged.matchTinOnSync ? 1 : 0,
    now,
    targetId
  );
  return getProfile(targetId);
}
function listAttachmentsForProfile(profileId) {
  const db = getDb();
  const id = profileId ?? getActiveProfileId(db);
  const rows = db.prepare(
    `SELECT id, return_id, filename, mime_type, size_bytes, uploaded_at
       FROM return_attachments WHERE profile_id = ? ORDER BY uploaded_at DESC`
  ).all(id);
  const map = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const returnId = String(r.return_id);
    const list = map.get(returnId) ?? [];
    list.push({
      id: String(r.id),
      returnId,
      filename: String(r.filename),
      mimeType: String(r.mime_type),
      sizeBytes: Number(r.size_bytes),
      uploadedAt: String(r.uploaded_at)
    });
    map.set(returnId, list);
  }
  return map;
}
function addAttachmentRecord(input) {
  const db = getDb();
  const ret = db.prepare("SELECT id, profile_id FROM filed_returns WHERE id = ?").get(input.returnId);
  if (!ret) return null;
  const id = `att_${crypto2.randomUUID()}`;
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    uploadedAt: now
  };
}
function getAttachmentRecord(attachmentId) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM return_attachments WHERE id = ?").get(attachmentId);
  if (!row) return null;
  return {
    id: String(row.id),
    returnId: String(row.return_id),
    filename: String(row.filename),
    mimeType: String(row.mime_type),
    sizeBytes: Number(row.size_bytes),
    storageName: String(row.storage_name)
  };
}
function deleteAttachmentRecord(attachmentId) {
  const db = getDb();
  const existing = getAttachmentRecord(attachmentId);
  if (!existing) return false;
  deleteAttachmentFile(existing.storageName);
  const res = db.prepare("DELETE FROM return_attachments WHERE id = ?").run(attachmentId);
  return Number(res.changes) > 0;
}
function listFiledReturns(profileId) {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const attMap = listAttachmentsForProfile(targetProfileId);
  const rows = db.prepare(
    `SELECT * FROM filed_returns
       WHERE profile_id = ? AND filing_status = 'FILED'
       ORDER BY date_filed DESC, period_end_date DESC`
  ).all(targetProfileId);
  return rows.map((r) => {
    const id = String(r.id);
    return {
      id,
      sourceFile: String(r.source_file),
      sourcePath: String(r.source_path),
      sourceType: String(r.source_type),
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
      filingStatus: "FILED",
      notes: String(r.notes),
      syncedAt: String(r.synced_at),
      attachments: attMap.get(id) ?? []
    };
  });
}
function upsertFiledReturn(record, profileId) {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existing = db.prepare("SELECT id FROM filed_returns WHERE profile_id = ? AND file_hash = ?").get(targetProfileId, record.fileHash);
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
    return "updated";
  }
  const id = `ret_${crypto2.randomUUID()}`;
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
  return "inserted";
}
function deleteFiledReturn(id) {
  const db = getDb();
  const profileId = getActiveProfileId(db);
  const atts = db.prepare("SELECT storage_name FROM return_attachments WHERE return_id = ? AND profile_id = ?").all(id, profileId);
  for (const att of atts) {
    deleteAttachmentFile(att.storage_name);
  }
  db.prepare("DELETE FROM return_attachments WHERE return_id = ? AND profile_id = ?").run(id, profileId);
  const res = db.prepare("DELETE FROM filed_returns WHERE id = ? AND profile_id = ?").run(id, profileId);
  return Number(res.changes) > 0;
}
function addScanLog(entry) {
  const db = getDb();
  const profileId = getActiveProfileId(db);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const result = db.prepare(`
      INSERT INTO scan_logs (
        profile_id, scanned_at, directory, trigger_type, total_files_found,
        filed_imported, filed_updated, drafts_excluded,
        non_matching_tin_excluded, invalid_skipped, status, message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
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
  db.prepare(`
    DELETE FROM scan_logs
    WHERE profile_id = ? AND id NOT IN (
      SELECT id FROM scan_logs WHERE profile_id = ? ORDER BY id DESC LIMIT 100
    )
  `).run(profileId, profileId);
  return {
    ...entry,
    id: Number(result.lastInsertRowid),
    scannedAt: now
  };
}
function listScanLogs(limit = 20, profileId) {
  const db = getDb();
  const targetProfileId = profileId ?? getActiveProfileId(db);
  const safeLimit = Math.max(1, Math.min(100, limit));
  const rows = db.prepare("SELECT * FROM scan_logs WHERE profile_id = ? ORDER BY id DESC LIMIT ?").all(targetProfileId, safeLimit);
  return rows.map((r) => ({
    id: Number(r.id),
    scannedAt: String(r.scanned_at),
    directory: String(r.directory),
    trigger: String(r.trigger_type),
    totalFilesFound: Number(r.total_files_found),
    filedImported: Number(r.filed_imported),
    filedUpdated: Number(r.filed_updated),
    draftsExcluded: Number(r.drafts_excluded),
    nonMatchingTinExcluded: Number(r.non_matching_tin_excluded),
    invalidSkipped: Number(r.invalid_skipped),
    status: String(r.status),
    message: String(r.message)
  }));
}
function getObligationsForCurrentState(profileId) {
  const profile = getProfile(profileId);
  const returns = listFiledReturns(profile.id);
  return computeUpcomingObligations(profile.requiredForms, returns);
}
function listProfileComplianceOverviews(referenceDate = /* @__PURE__ */ new Date()) {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM profiles ORDER BY id ASC").all();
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
    const unfiledActionable = annualDeadlines.filter((d) => d.status === "overdue" || d.status === "due-soon").map((d) => ({
      id: d.id,
      formCode: d.formCode,
      title: d.title,
      frequency: d.frequency,
      periodLabel: d.periodLabel,
      dueDate: d.dueDate,
      daysUntilDue: d.daysUntilDue,
      status: d.status === "overdue" ? "overdue" : "due-soon"
    }));
    const upcoming = computeUpcomingObligations(profile.requiredForms, returns, referenceDate);
    const seenKeys = new Set(unfiledActionable.map((u) => `${u.formCode}|${u.periodLabel}`));
    const upcomingExtra = upcoming.filter(
      (o) => o.status === "upcoming" && Boolean(o.dueDate) && !seenKeys.has(`${o.formCode}|${o.periodLabel}`)
    ).map((o) => ({
      id: `${o.formCode}-${o.dueDate}`,
      formCode: o.formCode,
      title: o.title,
      frequency: o.frequency,
      periodLabel: o.periodLabel,
      dueDate: o.dueDate,
      daysUntilDue: o.daysUntilDue,
      status: "upcoming"
    }));
    const overdueCount = unfiledActionable.filter((u) => u.status === "overdue").length;
    const dueSoonCount = unfiledActionable.filter((u) => u.status === "due-soon").length;
    const statusRank = {
      overdue: 0,
      "due-soon": 1,
      upcoming: 2
    };
    const unfiledForms = [...unfiledActionable, ...upcomingExtra].sort(
      (a, b) => statusRank[a.status] - statusRank[b.status] || a.dueDate.localeCompare(b.dueDate)
    );
    let complianceStatus = "up-to-date";
    if (profile.requiredForms.length === 0) {
      complianceStatus = "no-forms";
    } else if (overdueCount > 0) {
      complianceStatus = "overdue";
    } else if (dueSoonCount > 0) {
      complianceStatus = "due-soon";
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
      updatedAt: profile.updatedAt
    };
  });
}
function clearTransactionalData(profileId) {
  const db = getDb();
  const id = profileId ?? getActiveProfileId(db);
  const atts = db.prepare("SELECT storage_name FROM return_attachments WHERE profile_id = ?").all(id);
  for (const att of atts) {
    deleteAttachmentFile(att.storage_name);
  }
  db.prepare("DELETE FROM return_attachments WHERE profile_id = ?").run(id);
  db.prepare("DELETE FROM filed_returns WHERE profile_id = ?").run(id);
  db.prepare("DELETE FROM scan_logs WHERE profile_id = ?").run(id);
}
function resetProfileAndData() {
  const db = getDb();
  const id = getActiveProfileId(db);
  clearTransactionalData(id);
  if (id > 0) {
    db.prepare("DELETE FROM profiles WHERE id = ?").run(id);
  }
  const remaining = db.prepare("SELECT id FROM profiles ORDER BY id ASC LIMIT 1").get();
  setMeta("active_profile_id", remaining ? String(remaining.id) : "0", db);
}
function exportFullBackup() {
  const db = getDb();
  const profileRows = db.prepare("SELECT * FROM profiles ORDER BY id ASC").all();
  const returnRows = db.prepare("SELECT * FROM filed_returns WHERE filing_status = 'FILED' ORDER BY date_filed DESC").all();
  return {
    version: 2,
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    application: "RJSP BIR",
    author: "Rodney Jan S. Parian",
    activeProfileId: getActiveProfileId(db),
    settings: getSettings(),
    profiles: profileRows.map(mapProfileRow),
    filedReturns: returnRows.map((r) => ({
      id: String(r.id),
      profileId: Number(r.profile_id),
      sourceFile: String(r.source_file),
      sourcePath: String(r.source_path),
      sourceType: String(r.source_type),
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
      filingStatus: "FILED",
      notes: String(r.notes),
      syncedAt: String(r.synced_at)
    }))
  };
}
function importFullBackup(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Backup file must be a valid JSON object.");
  }
  const obj = payload;
  const rawProfiles = Array.isArray(obj.profiles) ? obj.profiles : obj.profile && typeof obj.profile === "object" ? [obj.profile] : [];
  if (rawProfiles.length === 0) {
    throw new Error("Backup file contains no taxpayer profiles.");
  }
  const db = getDb();
  const oldToNewProfileId = /* @__PURE__ */ new Map();
  let returnsRestored = 0;
  db.exec("BEGIN TRANSACTION;");
  try {
    const oldAtts = db.prepare("SELECT storage_name FROM return_attachments").all();
    db.exec(`
      DELETE FROM return_attachments;
      DELETE FROM filed_returns;
      DELETE FROM scan_logs;
      DELETE FROM profiles;
    `);
    for (const rawP of rawProfiles) {
      if (!rawP || typeof rawP !== "object") continue;
      const p = rawP;
      const oldId = Number(p.id) || 1;
      const newId = createBlankProfileRow(db, {
        fullName: String(p.fullName ?? ""),
        tradeName: String(p.tradeName ?? ""),
        tin: String(p.tin ?? ""),
        branchCode: String(p.branchCode ?? "00000"),
        rdoCode: String(p.rdoCode ?? ""),
        rdoName: String(p.rdoName ?? ""),
        classification: p.classification ?? "Individual - Self-Employed / Professional",
        taxRegime: p.taxRegime ?? "8_percent",
        vatStatus: p.vatStatus ?? "Non-VAT (8% Option)",
        lineOfBusiness: String(p.lineOfBusiness ?? ""),
        psicCode: String(p.psicCode ?? ""),
        registrationDate: String(p.registrationDate ?? ""),
        streetAddress: String(p.streetAddress ?? ""),
        barangay: String(p.barangay ?? ""),
        cityMunicipality: String(p.cityMunicipality ?? ""),
        province: String(p.province ?? ""),
        zipCode: String(p.zipCode ?? ""),
        email: String(p.email ?? ""),
        contactNumber: String(p.contactNumber ?? ""),
        requiredForms: Array.isArray(p.requiredForms) ? p.requiredForms.map(String) : [],
        ebirDirectory: String(p.ebirDirectory ?? ""),
        autoSyncEnabled: p.autoSyncEnabled !== false,
        matchTinOnSync: p.matchTinOnSync !== false
      });
      oldToNewProfileId.set(oldId, newId);
    }
    if (oldToNewProfileId.size === 0) {
      throw new Error("No valid taxpayer profiles found in backup.");
    }
    const defaultProfileId = Array.from(oldToNewProfileId.values())[0];
    const resolvePid = (raw) => oldToNewProfileId.get(Number(raw)) ?? defaultProfileId;
    const rawReturns = Array.isArray(obj.filedReturns) ? obj.filedReturns : [];
    for (const rawR of rawReturns) {
      if (!rawR || typeof rawR !== "object") continue;
      const r = rawR;
      if (r.filingStatus && String(r.filingStatus).toUpperCase() !== "FILED") continue;
      const formCode = normalizeFormCode(String(r.formCode || ""));
      const returnPeriod = String(r.returnPeriod || "").trim();
      const dateFiled = String(r.dateFiled || "").trim();
      const confirmationNumber = String(r.confirmationNumber || "").trim();
      if (!formCode || !returnPeriod || !dateFiled || !confirmationNumber) continue;
      const pid = resolvePid(r.profileId);
      const fileHash = typeof r.fileHash === "string" && r.fileHash ? r.fileHash : crypto2.createHash("sha256").update(`restore:${formCode}:${returnPeriod}:${confirmationNumber}:${dateFiled}`).digest("hex");
      upsertFiledReturn(
        {
          sourceFile: String(r.sourceFile || "Restored Backup"),
          sourcePath: String(r.sourcePath || "backup://restore"),
          sourceType: r.sourceType === "ebirforms_xml" ? "ebirforms_xml" : "manual_entry",
          fileHash,
          formCode,
          formVersion: String(r.formVersion || "Restored"),
          tin: String(r.tin || ""),
          branchCode: String(r.branchCode || "00000"),
          taxpayerName: String(r.taxpayerName || ""),
          returnPeriod,
          periodEndDate: String(r.periodEndDate || dateFiled),
          taxableYear: Number(r.taxableYear) || (/* @__PURE__ */ new Date()).getFullYear(),
          dateFiled,
          confirmationNumber,
          grossSales: Math.max(0, Number(r.grossSales) || 0),
          taxableIncome: Math.max(0, Number(r.taxableIncome) || 0),
          taxDue: Math.max(0, Number(r.taxDue) || 0),
          taxCredits: Math.max(0, Number(r.taxCredits) || 0),
          penalties: Math.max(0, Number(r.penalties) || 0),
          amountPayable: Math.max(0, Number(r.amountPayable) || 0),
          amountPaid: Math.max(0, Number(r.amountPaid) || 0),
          filingStatus: "FILED",
          notes: String(r.notes || "")
        },
        pid
      );
      returnsRestored++;
    }
    if (obj.settings && typeof obj.settings === "object") {
      saveSettings(obj.settings);
    }
    const targetActive = resolvePid(obj.activeProfileId);
    setMeta("active_profile_id", String(targetActive), db);
    db.exec("COMMIT;");
    for (const att of oldAtts) {
      deleteAttachmentFile(att.storage_name);
    }
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
  return {
    profilesRestored: oldToNewProfileId.size,
    returnsRestored
  };
}

// server/scanner.ts
import fs5 from "node:fs";
import os from "node:os";
import path5 from "node:path";
import crypto3 from "node:crypto";
var MAX_XML_BYTES = 5 * 1024 * 1024;
var MAX_SCAN_DEPTH3 = 3;
var MAX_FILES_PER_SCAN = 1500;
var SKIP_SCAN_DIRS = /* @__PURE__ */ new Set([
  "node_modules",
  ".git",
  "jre",
  "java",
  "bin",
  "lib",
  "help",
  "docs",
  "xslt",
  "xsd",
  "schema",
  "schemas",
  "fonts",
  "images",
  "img",
  "css",
  "js",
  "classes",
  "logs",
  "logfile",
  "profile",
  "profiles",
  "taxpayer",
  "taxpayers",
  "temp",
  "tmp",
  "install"
]);
function getCandidateEbirDirectories() {
  const home = os.homedir();
  const list = [];
  if (process.platform === "win32") {
    const seen = /* @__PURE__ */ new Set();
    const pushUnique = (p, label) => {
      const key = p.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({ path: p, label });
      }
    };
    pushUnique("C:\\eBIRForms", "eBIRForms Installation (C:\\eBIRForms)");
    try {
      for (const entry of fs5.readdirSync("C:\\", { withFileTypes: true })) {
        if (entry.isDirectory() && /^ebirforms/i.test(entry.name) && entry.name.toLowerCase() !== "ebirforms") {
          const full = path5.join("C:\\", entry.name);
          pushUnique(full, `eBIRForms Installation (${full})`);
        }
      }
    } catch {
    }
    pushUnique("C:\\eBIRForms\\IAF_RDO_Copy", "eBIRForms Default (IAF_RDO_Copy)");
    pushUnique("C:\\eBIRForms\\saves", "eBIRForms Default (saves)");
    pushUnique("C:\\Program Files (x86)\\eBIRForms", "Program Files (x86) eBIRForms");
    pushUnique("C:\\Program Files\\eBIRForms", "Program Files eBIRForms");
    pushUnique("D:\\eBIRForms", "Secondary Drive (D:\\eBIRForms)");
    pushUnique(path5.join(home, "Documents", "eBIRForms"), "Documents\\eBIRForms");
  } else {
    list.push(
      { path: path5.join(home, "eBIRForms"), label: "Home eBIRForms Installation" },
      { path: path5.join(home, "eBIRForms", "IAF_RDO_Copy"), label: "Home eBIRForms (IAF_RDO_Copy)" },
      { path: path5.join(home, "Documents", "eBIRForms"), label: "Documents/eBIRForms" }
    );
  }
  return list;
}
function collectXmlFiles(rootDir, depth = 0, out = [], maxDepth = MAX_SCAN_DEPTH3, maxFiles = MAX_FILES_PER_SCAN) {
  if (depth > maxDepth || out.length >= maxFiles) return out;
  let entries;
  try {
    entries = fs5.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (out.length >= maxFiles) break;
    if (entry.isSymbolicLink()) continue;
    const full = path5.resolve(rootDir, entry.name);
    if (!full.startsWith(rootDir + path5.sep)) continue;
    if (entry.isDirectory()) {
      if (SKIP_SCAN_DIRS.has(entry.name.toLowerCase())) continue;
      if (depth < maxDepth) {
        collectXmlFiles(full, depth + 1, out, maxDepth, maxFiles);
      }
    } else if (entry.isFile()) {
      const lower = entry.name.toLowerCase();
      if (lower.endsWith(".xml") || lower.endsWith(".ebir")) {
        out.push(full);
      }
    }
  }
  return out;
}
function getReturnSubfolders(rootDir) {
  return ["IAF_RDO_Copy", "saves"].map((sub) => path5.join(rootDir, sub)).filter((subPath) => {
    try {
      return fs5.existsSync(subPath) && fs5.statSync(subPath).isDirectory();
    } catch {
      return false;
    }
  });
}
function detectEbirDirectories() {
  return getCandidateEbirDirectories().map((candidate) => {
    const resolved = path5.resolve(candidate.path);
    let exists = false;
    let xmlCount = 0;
    try {
      if (fs5.existsSync(resolved) && fs5.statSync(resolved).isDirectory()) {
        exists = true;
        const subCandidates = getReturnSubfolders(resolved);
        if (subCandidates.length > 0) {
          const unique = /* @__PURE__ */ new Set();
          for (const sub of subCandidates) {
            for (const f of collectXmlFiles(sub, 0, [], 2, 400)) unique.add(f);
          }
          for (const f of collectXmlFiles(resolved, 0, [], 0, 200)) unique.add(f);
          xmlCount = unique.size;
        } else {
          xmlCount = collectXmlFiles(resolved, 0, [], 2, 400).length;
        }
      }
    } catch {
      exists = false;
      xmlCount = 0;
    }
    return {
      path: resolved,
      label: candidate.label,
      exists,
      xmlCount
    };
  });
}
function hashContent(content) {
  return crypto3.createHash("sha256").update(content, "utf8").digest("hex");
}
function scanDirectoryAndSync(directoryOverride, trigger = "manual") {
  const profile = getProfile();
  const targetRaw = (directoryOverride ?? profile.ebirDirectory ?? "").trim();
  if (!targetRaw || targetRaw.includes("\0")) {
    return addScanLog({
      directory: targetRaw || "(none)",
      trigger,
      totalFilesFound: 0,
      filedImported: 0,
      filedUpdated: 0,
      draftsExcluded: 0,
      nonMatchingTinExcluded: 0,
      invalidSkipped: 0,
      status: "directory_not_found",
      message: "No eBIRForms directory configured."
    });
  }
  const resolvedInput = path5.resolve(targetRaw);
  if (!fs5.existsSync(resolvedInput) || !fs5.statSync(resolvedInput).isDirectory()) {
    return addScanLog({
      directory: resolvedInput,
      trigger,
      totalFilesFound: 0,
      filedImported: 0,
      filedUpdated: 0,
      draftsExcluded: 0,
      nonMatchingTinExcluded: 0,
      invalidSkipped: 0,
      status: "directory_not_found",
      message: `Directory not found: ${resolvedInput}`
    });
  }
  const subCandidates = getReturnSubfolders(resolvedInput);
  const xmlSet = /* @__PURE__ */ new Set();
  if (subCandidates.length > 0) {
    for (const sub of subCandidates) {
      for (const f of collectXmlFiles(sub)) xmlSet.add(f);
    }
    for (const f of collectXmlFiles(resolvedInput, 0, [], 0)) xmlSet.add(f);
  } else {
    for (const f of collectXmlFiles(resolvedInput)) xmlSet.add(f);
  }
  const resolvedDir = resolvedInput;
  const xmlFiles = Array.from(xmlSet);
  const profileTin = normalizeTin(profile.tin);
  const allProfiles = listProfiles();
  const profileByTinBranch = /* @__PURE__ */ new Map();
  const profileByTin = /* @__PURE__ */ new Map();
  for (const p of allProfiles) {
    const pTin = normalizeTin(p.tin);
    if (pTin.length !== 9) continue;
    const branchKey = `${pTin}:${(p.branchCode || "00000").padStart(5, "0")}`;
    const entry = { id: p.id, fullName: p.fullName };
    if (!profileByTinBranch.has(branchKey) || p.id === profile.id) {
      profileByTinBranch.set(branchKey, entry);
    }
    if (!profileByTin.has(pTin) || p.id === profile.id) {
      profileByTin.set(pTin, entry);
    }
  }
  let filedImported = 0;
  let filedUpdated = 0;
  let draftsExcluded = 0;
  let nonMatchingTinExcluded = 0;
  let invalidSkipped = 0;
  for (const fullPath of xmlFiles) {
    try {
      const stat = fs5.statSync(fullPath);
      if (stat.size > MAX_XML_BYTES) {
        invalidSkipped++;
        continue;
      }
      const content = fs5.readFileSync(fullPath, "utf8");
      const fileHash = hashContent(content);
      const mtimeIso = stat.mtime instanceof Date && Number.isFinite(stat.mtime.getTime()) ? stat.mtime.toISOString().slice(0, 10) : void 0;
      const parsed = parseEbirXml(content, path5.basename(fullPath), fullPath, fileHash, mtimeIso);
      if (!parsed.isValidXml) {
        invalidSkipped++;
        continue;
      }
      if (!parsed.isFiled || !parsed.record) {
        draftsExcluded++;
        continue;
      }
      let targetProfileId = profile.id;
      if (parsed.rawTin && parsed.rawTin.length === 9) {
        const matchedProfile = profileByTinBranch.get(`${parsed.rawTin}:${parsed.record.branchCode}`) ?? profileByTin.get(parsed.rawTin);
        if (matchedProfile) {
          targetProfileId = matchedProfile.id;
          if (parsed.record.taxpayerName === "Unknown Taxpayer" && matchedProfile.fullName) {
            parsed.record.taxpayerName = matchedProfile.fullName;
          }
        } else if (profile.id <= 0 || profile.matchTinOnSync && profileTin.length === 9 && parsed.rawTin !== profileTin) {
          nonMatchingTinExcluded++;
          continue;
        }
      }
      if (targetProfileId <= 0) {
        nonMatchingTinExcluded++;
        continue;
      }
      const action = upsertFiledReturn(parsed.record, targetProfileId);
      if (action === "inserted") filedImported++;
      else filedUpdated++;
    } catch {
      invalidSkipped++;
    }
  }
  const message = xmlFiles.length === 0 ? "No XML or .ebir files found in directory." : `Scanned ${xmlFiles.length} file(s): ${filedImported} new filed, ${filedUpdated} synced, ${draftsExcluded} unfiled draft(s) excluded` + (nonMatchingTinExcluded > 0 ? `, ${nonMatchingTinExcluded} different TIN excluded` : "") + (invalidSkipped > 0 ? `, ${invalidSkipped} invalid skipped` : "") + ".";
  return addScanLog({
    directory: resolvedDir,
    trigger,
    totalFilesFound: xmlFiles.length,
    filedImported,
    filedUpdated,
    draftsExcluded,
    nonMatchingTinExcluded,
    invalidSkipped,
    status: "ok",
    message
  });
}
function ingestUploadedXmlFiles(files) {
  const profile = getProfile();
  const profileTin = normalizeTin(profile.tin);
  let filedImported = 0;
  let filedUpdated = 0;
  let draftsExcluded = 0;
  let nonMatchingTinExcluded = 0;
  let invalidSkipped = 0;
  for (const file of files.slice(0, 100)) {
    const safeName = path5.basename(String(file.filename || "return.xml"));
    const content = String(file.content || "");
    if (!content || Buffer.byteLength(content, "utf8") > MAX_XML_BYTES) {
      invalidSkipped++;
      continue;
    }
    const fileHash = hashContent(content);
    const parsed = parseEbirXml(content, safeName, `uploaded://${safeName}`, fileHash);
    if (!parsed.isValidXml) {
      invalidSkipped++;
      continue;
    }
    if (!parsed.isFiled || !parsed.record) {
      draftsExcluded++;
      continue;
    }
    if (profile.matchTinOnSync && profileTin.length === 9 && parsed.rawTin && parsed.rawTin.length === 9 && parsed.rawTin !== profileTin) {
      nonMatchingTinExcluded++;
      continue;
    }
    const action = upsertFiledReturn(parsed.record);
    if (action === "inserted") filedImported++;
    else filedUpdated++;
  }
  return addScanLog({
    directory: "Direct XML Upload",
    trigger: "upload",
    totalFilesFound: files.length,
    filedImported,
    filedUpdated,
    draftsExcluded,
    nonMatchingTinExcluded,
    invalidSkipped,
    status: "ok",
    message: `Uploaded ${files.length} file(s): ${filedImported} filed imported, ${filedUpdated} updated, ${draftsExcluded} unfiled draft(s) excluded.`
  });
}
var activeWatcher = null;
var watchedDir = "";
var watchDebounceTimer = null;
function refreshDirectoryWatcher() {
  const profile = getProfile();
  const target = profile.ebirDirectory ? path5.resolve(profile.ebirDirectory) : "";
  if (!profile.autoSyncEnabled || !target || !fs5.existsSync(target)) {
    if (activeWatcher) {
      activeWatcher.close();
      activeWatcher = null;
      watchedDir = "";
    }
    return;
  }
  if (watchedDir === target && activeWatcher) return;
  if (activeWatcher) {
    activeWatcher.close();
    activeWatcher = null;
  }
  try {
    activeWatcher = fs5.watch(target, { recursive: process.platform === "win32" }, (_eventType, filename) => {
      if (!filename) return;
      const lower = filename.toLowerCase();
      if (!lower.endsWith(".xml") && !lower.endsWith(".ebir")) return;
      if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
      watchDebounceTimer = setTimeout(() => {
        scanDirectoryAndSync(target, "auto_watch");
      }, 600);
    });
    watchedDir = target;
  } catch {
    activeWatcher = null;
    watchedDir = "";
  }
}

// server/buildKit.ts
import fs6 from "node:fs";
import path6 from "node:path";
import zlib from "node:zlib";
var ARCHIVE_PREFIX = "RJSP-BIR-Build-Kit";
var INCLUDE_FILES = [
  "BUILD_INSTALLER.bat",
  "BUILD_WINDOWS.md",
  "electron-builder.yml",
  "index.html",
  "metadata.json",
  "package.json",
  "tsconfig.json",
  "vite.config.ts",
  "server.ts"
];
var INCLUDE_DIRS = [
  "build",
  "dist",
  "dist-server",
  "electron",
  "public",
  "scripts",
  "server",
  "shared",
  "src"
];
var EXCLUDE_NAMES = /* @__PURE__ */ new Set([".DS_Store", "Thumbs.db", "__pycache__"]);
var CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let crc = 4294967295;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 255] ^ crc >>> 8;
  }
  return (crc ^ 4294967295) >>> 0;
}
function toDosTimeDate(date) {
  const year = Math.max(1980, date.getUTCFullYear());
  const dosDate = year - 1980 << 9 | date.getUTCMonth() + 1 << 5 | date.getUTCDate();
  const dosTime = date.getUTCHours() << 11 | date.getUTCMinutes() << 5 | Math.floor(date.getUTCSeconds() / 2);
  return { dosTime, dosDate };
}
function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, "/"), "utf8");
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });
    const useDeflate = compressed.length < uncompressed.length;
    const payload = useDeflate ? compressed : uncompressed;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(uncompressed);
    const { dosTime, dosDate } = toDosTimeDate(entry.mtime);
    const local = Buffer.allocUnsafe(30);
    local.writeUInt32LE(67324752, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(2048, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(uncompressed.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, payload);
    const central = Buffer.allocUnsafe(46);
    central.writeUInt32LE(33639248, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(2048, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(uncompressed.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  }
  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.allocUnsafe(22);
  eocd.writeUInt32LE(101010256, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}
function toCrlf(data) {
  const normalized = data.toString("utf8").replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n/g, "\r\n");
  return Buffer.from(normalized, "utf8");
}
function shouldIncludeFile(relPath) {
  const parts = relPath.split(/[\\/]/);
  for (const part of parts) {
    if (EXCLUDE_NAMES.has(part) || part.endsWith(".sqlite") || part.endsWith(".env")) {
      return false;
    }
  }
  return true;
}
function collectFiles(rootDir, dirRel, out) {
  const absDir = path6.join(rootDir, dirRel);
  if (!fs6.existsSync(absDir)) return;
  const items = fs6.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const item of items) {
    if (item.isSymbolicLink()) continue;
    if (EXCLUDE_NAMES.has(item.name)) continue;
    const rel = path6.posix.join(dirRel.replace(/\\/g, "/"), item.name);
    if (item.isDirectory()) {
      collectFiles(rootDir, rel, out);
    } else if (item.isFile() && shouldIncludeFile(rel)) {
      out.push(rel);
    }
  }
}
var BUILD_KIT_FILENAME = "RJSP-BIR-Windows-Build-Kit.zip";
var cachedArchive = null;
function getBuildKitZipPath(rootDir = process.cwd()) {
  return path6.resolve(rootDir, "build-kit", BUILD_KIT_FILENAME);
}
function buildOrGetBuildKitArchive(rootDir = process.cwd(), forceRebuild = false) {
  if (cachedArchive && !forceRebuild && cachedArchive.buffer.length > 5e4) {
    return cachedArchive;
  }
  const zipPath = getBuildKitZipPath(rootDir);
  if (!forceRebuild && fs6.existsSync(zipPath)) {
    const stat = fs6.statSync(zipPath);
    if (stat.size > 5e4) {
      const buf = fs6.readFileSync(zipPath);
      if (buf[0] === 80 && buf[1] === 75) {
        cachedArchive = {
          buffer: buf,
          generatedAt: stat.mtime.toISOString(),
          fileCount: 0
        };
        return cachedArchive;
      }
    }
  }
  const relFiles = [];
  for (const rel of INCLUDE_FILES) {
    const full = path6.join(rootDir, rel);
    if (fs6.existsSync(full) && fs6.statSync(full).isFile()) {
      relFiles.push(rel);
    }
  }
  for (const dir of INCLUDE_DIRS) {
    collectFiles(rootDir, dir, relFiles);
  }
  let version = "1.0.0";
  try {
    const pkg = JSON.parse(fs6.readFileSync(path6.join(rootDir, "package.json"), "utf8"));
    if (typeof pkg.version === "string" && pkg.version) version = pkg.version;
  } catch {
  }
  const now = /* @__PURE__ */ new Date();
  const entries = relFiles.map((rel) => {
    const full = path6.join(rootDir, rel);
    const stat = fs6.statSync(full);
    const raw = fs6.readFileSync(full);
    const data = rel.toLowerCase().endsWith(".bat") ? toCrlf(raw) : raw;
    return {
      name: `${ARCHIVE_PREFIX}/${rel}`,
      data,
      mtime: stat.mtime
    };
  });
  const fallbackIcons = [
    ["build/icon.ico", "public/favicon.ico"],
    ["build/icons/icon-32.png", "public/icon-32.png"],
    ["build/icons/icon-128.png", "public/icon-128.png"],
    ["build/icons/icon-256.png", "public/icon-256.png"]
  ];
  for (const [targetRel, sourceRel] of fallbackIcons) {
    if (relFiles.includes(targetRel)) continue;
    const sourceFull = path6.join(rootDir, sourceRel);
    if (fs6.existsSync(sourceFull) && fs6.statSync(sourceFull).isFile()) {
      const stat = fs6.statSync(sourceFull);
      entries.push({
        name: `${ARCHIVE_PREFIX}/${targetRel}`,
        data: fs6.readFileSync(sourceFull),
        mtime: stat.mtime
      });
      relFiles.push(targetRel);
    }
  }
  const manifestLines = [
    "RJSP BIR \u2014 Windows Build Kit Manifest",
    `Version: ${version}`,
    `Generated (UTC): ${now.toISOString()}`,
    "Author: RJSP (Rodney Jan S. Parian)",
    "",
    "HOW TO BUILD THE WINDOWS INSTALLER (.exe):",
    "1. Extract this zip archive completely to a Windows folder.",
    "2. Double-click BUILD_INSTALLER.bat (or run scripts\\build-win.bat).",
    "3. Wait for the build script to finish.",
    `4. Find the standalone installer at: release\\RJSP-BIR-Setup-${version}.exe`,
    "",
    "NOTE ON WINDOWS RUNTIME BINARIES & DLLS:",
    "Because this kit is exported from the Linux Web Preview environment,",
    "platform-specific Windows binaries (Electron executable, Chromium DLLs,",
    "portable Node.js 22 runtime, and NSIS compiler) are automatically downloaded",
    "and bundled into the final .exe installer by BUILD_INSTALLER.bat on Windows.",
    "No personal data, .env files, or local SQLite tax records are included.",
    "",
    `BUNDLED FILES (${relFiles.length}):`,
    ...relFiles.map((f) => `  - ${f}`),
    ""
  ];
  entries.push({
    name: `${ARCHIVE_PREFIX}/KIT_MANIFEST.txt`,
    data: toCrlf(Buffer.from(manifestLines.join("\n"), "utf8")),
    mtime: now
  });
  const buffer = createZipBuffer(entries);
  try {
    const outDir = path6.dirname(zipPath);
    if (!fs6.existsSync(outDir)) fs6.mkdirSync(outDir, { recursive: true });
    fs6.writeFileSync(zipPath, buffer);
  } catch {
  }
  cachedArchive = {
    buffer,
    generatedAt: now.toISOString(),
    fileCount: relFiles.length + 1
  };
  return cachedArchive;
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var HOST = process.env.HOST || "0.0.0.0";
var isProduction = process.env.NODE_ENV === "production";
var SERVER_DIR = path7.dirname(fileURLToPath(import.meta.url));
function resolveAppRootDir() {
  const candidates = [
    path7.resolve(SERVER_DIR),
    path7.resolve(SERVER_DIR, ".."),
    path7.resolve(process.cwd())
  ];
  return candidates.find((dir) => fs7.existsSync(path7.join(dir, "dist", "index.html"))) || path7.resolve(process.cwd());
}
function buildBootstrapPayload() {
  return {
    profile: getProfile(),
    profiles: listProfiles(),
    profileOverviews: listProfileComplianceOverviews(),
    activeProfileId: getActiveProfileId(),
    filedReturns: listFiledReturns(),
    scanLogs: listScanLogs(20),
    detectedDirectories: detectEbirDirectories(),
    settings: getSettings(),
    dbPath: DB_PATH,
    platform: process.platform,
    obligations: getObligationsForCurrentState()
  };
}
function buildSyncResponse(scanLog) {
  return {
    scanLog,
    filedReturns: listFiledReturns(),
    obligations: getObligationsForCurrentState(),
    detectedDirectories: detectEbirDirectories()
  };
}
function importEbirProfilesFromDisk(dirParam = "") {
  const active = getProfile();
  const candidates = [
    dirParam,
    active.ebirDirectory,
    ...getCandidateEbirDirectories().map((c) => c.path)
  ].filter(Boolean);
  const scanned = scanAndAdaptEbirProfiles(candidates);
  if (!scanned.format.detected || scanned.profiles.length === 0) {
    return { scanned, imported: 0, updated: 0 };
  }
  const detectedDir = scanned.format.scannedDirectory;
  const detectedRootDir = /^(?:profile|profiles|taxpayer|taxpayers)$/i.test(
    path7.basename(detectedDir)
  ) ? path7.dirname(detectedDir) : detectedDir;
  const existing = listProfiles();
  let blankSlot = existing.find((p) => !p.fullName.trim() && !p.tin.trim());
  const initialActiveId = getActiveProfileId();
  let imported = 0;
  let updated = 0;
  let firstImportedId = null;
  for (const rec of scanned.profiles) {
    const recTin9 = normalizeTin(rec.tin);
    const match = existing.find(
      (p) => recTin9.length === 9 && normalizeTin(p.tin) === recTin9 && (p.branchCode === rec.branchCode || !rec.branchCode && p.branchCode === "00000")
    );
    const rdoPreset = rec.rdoCode ? RDO_PRESETS.find((r) => r.code.toUpperCase() === rec.rdoCode.trim().toUpperCase()) : void 0;
    const patch = {
      ...rec.fullName ? { fullName: rec.fullName } : {},
      ...rec.tradeName ? { tradeName: rec.tradeName } : {},
      ...rec.tin ? { tin: rec.tin } : {},
      ...rec.branchCode ? { branchCode: rec.branchCode } : {},
      ...rec.rdoCode ? { rdoCode: rec.rdoCode } : {},
      ...rdoPreset?.name ? { rdoName: rdoPreset.name } : {},
      ...rec.lineOfBusiness ? { lineOfBusiness: rec.lineOfBusiness } : {},
      ...rec.psicCode ? { psicCode: rec.psicCode } : {},
      ...rec.streetAddress ? { streetAddress: rec.streetAddress } : {},
      ...rec.barangay ? { barangay: rec.barangay } : {},
      ...rec.cityMunicipality ? { cityMunicipality: rec.cityMunicipality } : {},
      ...rec.province ? { province: rec.province } : {},
      ...rec.zipCode ? { zipCode: rec.zipCode } : {},
      ...rec.email ? { email: rec.email } : {},
      ...rec.contactNumber ? { contactNumber: rec.contactNumber } : {},
      ebirDirectory: dirParam || active.ebirDirectory || detectedRootDir
    };
    if (match) {
      updateProfile(patch, match.id);
      if (firstImportedId === null) firstImportedId = match.id;
      updated++;
    } else if (blankSlot) {
      const saved = updateProfile(patch, blankSlot.id);
      if (firstImportedId === null) firstImportedId = saved.id;
      blankSlot = void 0;
      imported++;
    } else {
      const created = createProfile(patch);
      existing.push(created);
      if (firstImportedId === null) firstImportedId = created.id;
      imported++;
    }
  }
  if (firstImportedId !== null) {
    const wasBlank = !active.fullName.trim() && !active.tin.trim();
    setActiveProfileId(wasBlank ? firstImportedId : initialActiveId);
  }
  if (imported > 0 || updated > 0) {
    setMeta("ebir_profiles_auto_imported", "1");
  }
  return { scanned, imported, updated };
}
function autoImportEbirProfilesIfEmpty(dirParam = "") {
  try {
    if (getMeta("ebir_profiles_auto_imported") === "1") return 0;
    const existing = listProfiles();
    const isEmptyOrBlank = existing.length === 0 || existing.length === 1 && !existing[0].fullName.trim() && !existing[0].tin.trim();
    if (!isEmptyOrBlank) return 0;
    const result = importEbirProfilesFromDisk(dirParam);
    if (result.imported > 0) {
      refreshDirectoryWatcher();
    }
    return result.imported;
  } catch (err) {
    console.error("[server] Profile auto-import error:", err);
    return 0;
  }
}
async function startServer() {
  const profile = getProfile();
  console.log(`[server] Local database ready: ${DB_PATH}`);
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "20mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, dbPath: path7.basename(DB_PATH) });
  });
  app.get("/api/bootstrap", (_req, res) => {
    try {
      res.json(buildBootstrapPayload());
    } catch {
      res.status(500).json({ error: "Failed to read local database." });
    }
  });
  app.put("/api/profile", (req, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== "object") {
        res.status(400).json({ error: "Invalid profile payload." });
        return;
      }
      if (typeof body.fullName === "string" && !body.fullName.trim()) {
        res.status(400).json({ error: "Registered full name is required." });
        return;
      }
      const updated = updateProfile(body);
      refreshDirectoryWatcher();
      let scanLog = null;
      if (updated.autoSyncEnabled && updated.ebirDirectory) {
        scanLog = scanDirectoryAndSync(updated.ebirDirectory, "profile_update");
      }
      res.json({
        profile: updated,
        profiles: listProfiles(),
        activeProfileId: getActiveProfileId(),
        scanLog,
        filedReturns: listFiledReturns(),
        obligations: getObligationsForCurrentState(),
        detectedDirectories: detectEbirDirectories(),
        scanLogs: listScanLogs(20)
      });
    } catch {
      res.status(500).json({ error: "Failed to update taxpayer profile." });
    }
  });
  app.get("/api/profiles", (_req, res) => {
    try {
      res.json({
        profiles: listProfiles(),
        activeProfileId: getActiveProfileId()
      });
    } catch {
      res.status(500).json({ error: "Failed to list taxpayer profiles." });
    }
  });
  app.get("/api/profiles/overview", (_req, res) => {
    try {
      res.json({
        profileOverviews: listProfileComplianceOverviews(),
        activeProfileId: getActiveProfileId()
      });
    } catch {
      res.status(500).json({ error: "Failed to compute taxpayer compliance overview." });
    }
  });
  app.post("/api/profiles", (req, res) => {
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      createProfile(body);
      refreshDirectoryWatcher();
      res.status(201).json(buildBootstrapPayload());
    } catch {
      res.status(500).json({ error: "Failed to create taxpayer profile." });
    }
  });
  app.post("/api/profiles/:id/activate", (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid profile ID." });
        return;
      }
      const ok = setActiveProfileId(id);
      if (!ok) {
        res.status(404).json({ error: "Taxpayer profile not found." });
        return;
      }
      refreshDirectoryWatcher();
      res.json(buildBootstrapPayload());
    } catch {
      res.status(500).json({ error: "Failed to switch taxpayer profile." });
    }
  });
  app.get("/api/profiles/:id/delete-preview", (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid profile ID." });
        return;
      }
      const candidates = getCandidateEbirDirectories().map((c) => c.path);
      const preview = getProfileDeletePreview(id, candidates);
      if (!preview) {
        res.status(404).json({ error: "Taxpayer profile not found." });
        return;
      }
      res.json(preview);
    } catch {
      res.status(500).json({ error: "Failed to scan related files for deletion." });
    }
  });
  app.delete("/api/profiles/:id", (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid profile ID." });
        return;
      }
      const deleteEbirFiles = req.body?.deleteEbirFiles === true || req.query.deleteEbirFiles === "true";
      const candidates = getCandidateEbirDirectories().map((c) => c.path);
      const deleteResult = deleteProfile(id, {
        deleteEbirFiles,
        candidateDirectories: candidates
      });
      if (!deleteResult) {
        res.status(404).json({ error: "Taxpayer profile not found." });
        return;
      }
      setMeta("ebir_profiles_auto_imported", "1");
      refreshDirectoryWatcher();
      res.json({
        deleteResult,
        bootstrap: buildBootstrapPayload()
      });
    } catch {
      res.status(500).json({ error: "Failed to delete taxpayer profile." });
    }
  });
  app.get("/api/ebir/profile-format", (req, res) => {
    try {
      const profile2 = getProfile();
      const dirParam = typeof req.query.directory === "string" ? req.query.directory.trim() : "";
      const candidates = [
        dirParam,
        profile2.ebirDirectory,
        ...getCandidateEbirDirectories().map((c) => c.path)
      ].filter(Boolean);
      const scanned = scanAndAdaptEbirProfiles(candidates);
      res.json(scanned);
    } catch {
      res.status(500).json({ error: "Failed to scan eBIRForms profile file format." });
    }
  });
  app.post("/api/ebir/profile-format/import", (req, res) => {
    try {
      const dirParam = typeof req.body?.directory === "string" ? req.body.directory.trim() : "";
      const { scanned, imported, updated } = importEbirProfilesFromDisk(dirParam);
      if (!scanned.format.detected || scanned.profiles.length === 0) {
        res.status(404).json({
          error: scanned.format.notes || "No readable eBIRForms profile records found on disk.",
          format: scanned.format
        });
        return;
      }
      refreshDirectoryWatcher();
      res.json({
        imported,
        updated,
        format: scanned.format,
        bootstrap: buildBootstrapPayload()
      });
    } catch {
      res.status(500).json({ error: "Failed to import eBIRForms profiles from disk." });
    }
  });
  app.post("/api/ebir/profile-format/write", (req, res) => {
    try {
      const profile2 = getProfile();
      const dirParam = typeof req.body?.directory === "string" ? req.body.directory.trim() : "";
      const candidates = [
        dirParam,
        profile2.ebirDirectory,
        ...getCandidateEbirDirectories().map((c) => c.path)
      ].filter(Boolean);
      const scanned = scanAndAdaptEbirProfiles(candidates);
      if (!scanned.format.detected) {
        res.status(404).json({
          error: scanned.format.notes || "No existing eBIRForms profile format found on disk.",
          format: scanned.format
        });
        return;
      }
      const result = writeProfileInAdaptedFormat(profile2, scanned.format);
      if (!result.ok) {
        res.status(400).json({ error: result.error, format: scanned.format });
        return;
      }
      res.json({ ...result, format: scanned.format });
    } catch {
      res.status(500).json({ error: "Failed to write profile in adapted eBIRForms format." });
    }
  });
  app.post("/api/sync", (req, res) => {
    try {
      const dirOverride = typeof req.body?.directory === "string" ? req.body.directory.trim() : void 0;
      if (dirOverride) {
        updateProfile({ ebirDirectory: dirOverride });
        refreshDirectoryWatcher();
      }
      autoImportEbirProfilesIfEmpty(dirOverride || "");
      const scanLog = scanDirectoryAndSync(dirOverride, "manual");
      res.json({
        ...buildSyncResponse(scanLog),
        profile: getProfile(),
        profiles: listProfiles(),
        profileOverviews: listProfileComplianceOverviews(),
        activeProfileId: getActiveProfileId(),
        scanLogs: listScanLogs(20)
      });
    } catch (err) {
      console.error("[server] /api/sync error:", err);
      const detail = err instanceof Error && err.message ? `: ${err.message}` : ".";
      res.status(500).json({ error: `Failed to scan eBIRForms directory${detail}` });
    }
  });
  app.post("/api/returns/upload", (req, res) => {
    try {
      const files = req.body?.files;
      if (!Array.isArray(files) || files.length === 0) {
        res.status(400).json({ error: "No XML files provided." });
        return;
      }
      const sanitized = files.filter((f) => f && typeof f.filename === "string" && typeof f.content === "string").map((f) => ({ filename: f.filename, content: f.content }));
      if (sanitized.length === 0) {
        res.status(400).json({ error: "Uploaded files must contain valid XML text." });
        return;
      }
      const scanLog = ingestUploadedXmlFiles(sanitized);
      res.json({
        ...buildSyncResponse(scanLog),
        scanLogs: listScanLogs(20)
      });
    } catch {
      res.status(500).json({ error: "Failed to parse uploaded XML files." });
    }
  });
  app.post("/api/returns/manual", (req, res) => {
    try {
      const b = req.body;
      const formCode = normalizeFormCode(String(b?.formCode || ""));
      const returnPeriod = String(b?.returnPeriod || "").trim();
      const dateFiled = String(b?.dateFiled || "").trim();
      const confirmationNumber = String(b?.confirmationNumber || "").trim();
      if (!formCode || !returnPeriod || !dateFiled || !confirmationNumber) {
        res.status(400).json({
          error: "Form code, return period, date filed, and confirmation number are required for filed returns."
        });
        return;
      }
      const yearMatch = /(20\d{2})/.exec(returnPeriod) || /(20\d{2})/.exec(dateFiled);
      const taxableYear = yearMatch ? Number(yearMatch[1]) : (/* @__PURE__ */ new Date()).getFullYear();
      const profile2 = getProfile();
      const grossSales = Math.max(0, Number(b.grossSales) || 0);
      const taxableIncome = Math.max(0, Number(b.taxableIncome) || 0);
      const taxDue = Math.max(0, Number(b.taxDue) || 0);
      const taxCredits = Math.max(0, Number(b.taxCredits) || 0);
      const penalties = Math.max(0, Number(b.penalties) || 0);
      const amountPayable = b.amountPayable !== void 0 && b.amountPayable !== "" ? Math.max(0, Number(b.amountPayable) || 0) : Math.max(0, taxDue - taxCredits + penalties);
      const amountPaid = b.amountPaid !== void 0 && b.amountPaid !== "" ? Math.max(0, Number(b.amountPaid) || 0) : amountPayable;
      const fileHash = hashContent(`manual:${formCode}:${returnPeriod}:${confirmationNumber}:${dateFiled}`);
      upsertFiledReturn({
        sourceFile: "Manual Verified Filing",
        sourcePath: "manual://entry",
        sourceType: "manual_entry",
        fileHash,
        formCode,
        formVersion: "Manual",
        tin: profile2.tin || "Not set",
        branchCode: profile2.branchCode || "00000",
        taxpayerName: profile2.fullName || "Taxpayer",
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
        filingStatus: "FILED",
        notes: String(b.notes || "").trim()
      });
      res.status(201).json({
        filedReturns: listFiledReturns(),
        obligations: getObligationsForCurrentState()
      });
    } catch {
      res.status(500).json({ error: "Failed to save filed return." });
    }
  });
  app.delete("/api/returns/:id", (req, res) => {
    try {
      const deleted = deleteFiledReturn(String(req.params.id));
      if (!deleted) {
        res.status(404).json({ error: "Filed return not found." });
        return;
      }
      res.json({
        filedReturns: listFiledReturns(),
        obligations: getObligationsForCurrentState()
      });
    } catch {
      res.status(500).json({ error: "Failed to delete filed return." });
    }
  });
  app.post("/api/returns/:id/attachments", (req, res) => {
    try {
      const returnId = String(req.params.id);
      const filename = String(req.body?.filename || "");
      const base64 = String(req.body?.base64 || "");
      const validated = validateAttachmentUpload(filename, base64);
      if ("error" in validated) {
        res.status(400).json({ error: validated.error });
        return;
      }
      const storageName = saveAttachmentBuffer(validated.ext, validated.buffer);
      const attachment = addAttachmentRecord({
        returnId,
        filename: validated.safeName,
        mimeType: validated.mimeType,
        sizeBytes: validated.buffer.length,
        storageName
      });
      if (!attachment) {
        deleteAttachmentFile(storageName);
        res.status(404).json({ error: "Filed return not found." });
        return;
      }
      res.status(201).json({
        attachment,
        filedReturns: listFiledReturns()
      });
    } catch {
      res.status(500).json({ error: "Failed to save attachment." });
    }
  });
  app.get("/api/attachments/:id/download", (req, res) => {
    try {
      const record = getAttachmentRecord(String(req.params.id));
      if (!record) {
        res.status(404).json({ error: "Attachment not found." });
        return;
      }
      const buffer = readAttachmentBuffer(record.storageName);
      if (!buffer) {
        res.status(404).json({ error: "Attachment file is missing on disk." });
        return;
      }
      const safeHeaderName = record.filename.replace(/["\r\n]/g, "_");
      res.status(200);
      res.setHeader("Content-Type", record.mimeType);
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Content-Disposition", `attachment; filename="${safeHeaderName}"`);
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(buffer);
    } catch {
      res.status(500).json({ error: "Failed to download attachment." });
    }
  });
  app.get("/api/attachments/:id/json-payload", (req, res) => {
    try {
      const record = getAttachmentRecord(String(req.params.id));
      if (!record) {
        res.status(404).json({ error: "Attachment not found." });
        return;
      }
      const buffer = readAttachmentBuffer(record.storageName);
      if (!buffer) {
        res.status(404).json({ error: "Attachment file is missing on disk." });
        return;
      }
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.json({
        filename: record.filename,
        mimeType: record.mimeType,
        sizeBytes: buffer.length,
        base64: buffer.toString("base64")
      });
    } catch {
      res.status(500).json({ error: "Failed to serialize attachment." });
    }
  });
  app.delete("/api/attachments/:id", (req, res) => {
    try {
      const ok = deleteAttachmentRecord(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: "Attachment not found." });
        return;
      }
      res.json({ filedReturns: listFiledReturns() });
    } catch {
      res.status(500).json({ error: "Failed to delete attachment." });
    }
  });
  app.put("/api/settings", (req, res) => {
    try {
      const saved = saveSettings(req.body || {});
      res.json({ settings: saved });
    } catch {
      res.status(500).json({ error: "Failed to save settings." });
    }
  });
  app.get("/api/export/csv", (req, res) => {
    try {
      const scope = String(req.query.scope || "returns");
      const yearParam = String(req.query.year || "all");
      const profile2 = getProfile();
      let filename = "rjsp-bir-filed-returns.csv";
      let lines = [];
      if (scope === "obligations") {
        filename = "rjsp-bir-filing-schedule.csv";
        const rows = getObligationsForCurrentState();
        lines.push(
          ["BIR Form", "Title", "Frequency", "Next Period", "Due Date", "Status", "Last Filed Period", "Last Filed Date", "Rule"].map(csvEscape).join(",")
        );
        for (const r of rows) {
          lines.push(
            [
              r.formCode,
              r.title,
              r.frequency,
              r.periodLabel,
              r.dueDate || "As needed",
              r.status,
              r.lastFiledPeriod || "",
              r.lastFiledDate || "",
              r.dueRule
            ].map(csvEscape).join(",")
          );
        }
      } else {
        const all = listFiledReturns();
        const filtered = yearParam !== "all" && /^\d{4}$/.test(yearParam) ? all.filter((r) => r.taxableYear === Number(yearParam)) : all;
        lines.push(
          [
            "Taxpayer",
            "TIN",
            "BIR Form",
            "Return Period",
            "Taxable Year",
            "Date Filed",
            "Confirmation No.",
            "Gross Sales (PHP)",
            "Taxable Income (PHP)",
            "Tax Due (PHP)",
            "Tax Credits (PHP)",
            "Penalties (PHP)",
            "Amount Payable (PHP)",
            "Amount Paid (PHP)",
            "Source File"
          ].map(csvEscape).join(",")
        );
        for (const r of filtered) {
          lines.push(
            [
              r.taxpayerName || profile2.fullName,
              r.tin || profile2.tin,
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
              r.sourceFile
            ].map(csvEscape).join(",")
          );
        }
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send("\uFEFF" + lines.join("\r\n") + "\r\n");
    } catch {
      res.status(500).json({ error: "Failed to export CSV report." });
    }
  });
  app.get("/api/export/json", (_req, res) => {
    try {
      const payload = exportFullBackup();
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="rjsp-bir-local-backup.json"');
      res.setHeader("Cache-Control", "no-store");
      res.send(JSON.stringify(payload, null, 2));
    } catch {
      res.status(500).json({ error: "Failed to export JSON backup." });
    }
  });
  app.post("/api/import/json", (req, res) => {
    try {
      const summary = importFullBackup(req.body);
      refreshDirectoryWatcher();
      res.json({
        summary,
        bootstrap: buildBootstrapPayload()
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid backup JSON file.";
      res.status(400).json({ error: message });
    }
  });
  app.post("/api/data/clear", (_req, res) => {
    try {
      resetProfileAndData();
      setMeta("ebir_profiles_auto_imported", "1");
      refreshDirectoryWatcher();
      res.json(buildBootstrapPayload());
    } catch {
      res.status(500).json({ error: "Failed to clear local records." });
    }
  });
  app.get("/api/build-kit/info", (_req, res) => {
    try {
      const archive = buildOrGetBuildKitArchive(process.cwd());
      res.setHeader("Cache-Control", "no-store");
      res.json({
        available: true,
        filename: BUILD_KIT_FILENAME,
        sizeBytes: archive.buffer.length,
        generatedAt: archive.generatedAt
      });
    } catch {
      res.status(500).json({ error: "Failed to read build kit metadata." });
    }
  });
  app.get("/api/build-kit/download", (_req, res) => {
    try {
      const archive = buildOrGetBuildKitArchive(process.cwd());
      res.status(200);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Length", String(archive.buffer.length));
      res.setHeader("Content-Disposition", `attachment; filename="${BUILD_KIT_FILENAME}"`);
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(archive.buffer);
    } catch {
      res.status(500).json({ error: "Failed to prepare Windows build kit archive." });
    }
  });
  app.get("/api/build-kit/json-payload", (_req, res) => {
    try {
      const archive = buildOrGetBuildKitArchive(process.cwd());
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.json({
        filename: BUILD_KIT_FILENAME,
        sizeBytes: archive.buffer.length,
        base64: archive.buffer.toString("base64")
      });
    } catch {
      res.status(500).json({ error: "Failed to serialize Windows build kit archive." });
    }
  });
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path7.join(resolveAppRootDir(), "dist");
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path7.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, HOST, () => {
    console.log(`RJSP BIR server listening on http://${HOST}:${PORT}`);
    setTimeout(() => {
      try {
        const before = getProfile();
        const autoImportedCount = autoImportEbirProfilesIfEmpty(before.ebirDirectory);
        if (autoImportedCount > 0) {
          console.log(`[server] Startup eBIRForms profile auto-import: ${autoImportedCount} profile(s)`);
        }
        const current = getProfile();
        if (current.autoSyncEnabled && current.ebirDirectory && fs7.existsSync(current.ebirDirectory)) {
          const log = scanDirectoryAndSync(current.ebirDirectory, "startup");
          console.log(`[server] Startup auto-sync: ${log.message}`);
        }
        refreshDirectoryWatcher();
      } catch (err) {
        console.error("[server] Startup auto-sync error:", err);
      }
    }, 150);
  });
}
startServer().catch((err) => {
  console.error("Failed to start RJSP BIR server:", err);
  process.exit(1);
});
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Secure local disk storage for PDF payment receipts & BIR email confirmations.
 */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Real auto-scanner, format adapter, parser, serializer, and safe updater for
 * eBIRForms taxpayer profile files (XML single/shared, JSON, INI/key-value, delimited).
 */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Real, non-simulated discovery and deletion of eBIRForms profile entries
 * and taxpayer XML/return files on disk.
 */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure-Node Windows Build Kit ZIP generator (zero external dependencies).
 * Strictly allowlists source files, built dist/, icons, Electron shell, and
 * Windows .bat/.ps1 scripts. Never includes .env, SQLite DBs, or user data.
 */
