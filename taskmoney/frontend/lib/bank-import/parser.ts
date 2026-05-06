import * as XLSX from "xlsx";

import { suggestCategory } from "@/lib/bank-import/categorization";
import { findDuplicate } from "@/lib/bank-import/duplicate-detection";
import { findPossibleTransfer, looksLikeTransfer } from "@/lib/bank-import/transfer-detection";
import type { BankColumnKey, BankPresetDefinition, ColumnMapping, ParsedBankRow, RawBankRow } from "@/lib/bank-import/types";
import { alfaPreset } from "@/lib/bank-import/presets/alfa";
import { genericPreset } from "@/lib/bank-import/presets/generic";
import { sberPreset } from "@/lib/bank-import/presets/sber";
import { tinkoffPreset } from "@/lib/bank-import/presets/tinkoff";
import type { Account, BankPreset, Category, CurrencyCode, Transaction } from "@/lib/types";

export const bankPresets: Record<BankPreset, BankPresetDefinition> = {
  tinkoff: tinkoffPreset,
  sber: sberPreset,
  alfa: alfaPreset,
  generic: genericPreset
};

const supportedCurrencies: CurrencyCode[] = ["RUB", "USD", "EUR", "CNY", "KZT", "TRY", "AED", "GBP"];

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function readCell(row: RawBankRow, column?: string) {
  if (!column) return "";
  const value = row[column];
  return value == null ? "" : String(value).trim();
}

export function inferColumnMapping(headers: string[], preset: BankPresetDefinition): ColumnMapping {
  const normalized = new Map(headers.map((header) => [normalizeHeader(header), header]));
  const mapping: ColumnMapping = {};

  (Object.keys(preset.aliases) as BankColumnKey[]).forEach((key) => {
    const aliases = preset.aliases[key].map(normalizeHeader);
    const exact = aliases.map((alias) => normalized.get(alias)).find(Boolean);
    if (exact) {
      mapping[key] = exact;
      return;
    }
    const fuzzy = headers.find((header) => aliases.some((alias) => normalizeHeader(header).includes(alias)));
    if (fuzzy) mapping[key] = fuzzy;
  });

  return mapping;
}

function parseDate(value: string) {
  const clean = value.trim();
  if (!clean) return null;
  const direct = new Date(clean);
  if (!Number.isNaN(direct.getTime())) return direct.toISOString().slice(0, 10);

  const match = clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (!match) return null;
  const [, day, month, rawYear] = match;
  const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function parseAmount(value: string) {
  const negative = value.includes("(") || value.includes("-") || /расход|списание/i.test(value);
  const clean = value
    .replace(/[^\d,.-]/g, "")
    .replace(/\s+/g, "")
    .replace(",", ".");
  const parsed = Number(clean.replace(/(?!^)-/g, ""));
  if (!Number.isFinite(parsed)) return 0;
  return negative ? -Math.abs(parsed) : parsed;
}

function parseCurrency(value: string, fallback: CurrencyCode) {
  const upper = value.toUpperCase();
  if (upper.includes("₽") || upper.includes("РУБ")) return "RUB";
  return supportedCurrencies.find((currency) => upper.includes(currency)) ?? fallback;
}

function kindFrom(amount: number, operationType: string, description: string) {
  const context = `${operationType} ${description}`.toLowerCase();
  if (looksLikeTransfer(context)) return "transfer";
  if (/доход|пополнение|зачисление|income|credit/i.test(context) && amount >= 0) return "income";
  if (/расход|списание|expense|debit/i.test(context) && amount <= 0) return "expense";
  return amount >= 0 ? "income" : "expense";
}

export async function parseBankFile(file: File) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<RawBankRow>(worksheet, { defval: "", raw: false });
  const headers = rows[0] ? Object.keys(rows[0]) : [];
  const hash = await hashFile(buffer);
  return { rows, headers, hash };
}

export async function hashFile(buffer: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function buildPreview(input: {
  rows: RawBankRow[];
  mapping: ColumnMapping;
  account: Account;
  categories: Category[];
  existingTransactions: Transaction[];
}) {
  return input.rows.map((row, index): ParsedBankRow => {
    const rawDate = readCell(row, input.mapping.date);
    const rawAmount = readCell(row, input.mapping.amount);
    const rawCurrency = readCell(row, input.mapping.currency);
    const rawDescription = readCell(row, input.mapping.description);
    const rawOperationType = readCell(row, input.mapping.operationType);
    const rawCategory = readCell(row, input.mapping.category);
    const amount = parseAmount(rawAmount);
    const currency = parseCurrency(`${rawCurrency} ${rawAmount}`, input.account.currency);
    const date = parseDate(rawDate);
    const description = rawDescription || rawOperationType || "Bank transaction";
    const category = suggestCategory(`${description} ${rawCategory}`, input.categories);
    const baseKind = kindFrom(amount, rawOperationType, description);

    const result: ParsedBankRow = {
      id: `${index}-${rawDate}-${rawAmount}`,
      raw: row,
      rawDate,
      rawAmount,
      rawCurrency,
      rawDescription,
      rawOperationType,
      date,
      amount,
      currency,
      description,
      operationType: rawOperationType,
      kind: baseKind,
      categoryName: category?.name ?? (rawCategory || null),
      categoryId: category?.id ?? null,
      status: "will_import",
      error: null,
      duplicateOfId: null,
      transferMatchId: null,
      targetAccountId: null
    };

    if (!date || !rawAmount || amount === 0) {
      return { ...result, status: "error", error: "Could not parse date or amount" };
    }

    const duplicate = findDuplicate(result, input.existingTransactions, input.account.id);
    if (duplicate) {
      return { ...result, status: "duplicate", duplicateOfId: duplicate.id };
    }

    const transferMatch = findPossibleTransfer(result, input.existingTransactions, input.account.id);
    if (transferMatch) {
      return {
        ...result,
        kind: "transfer",
        status: "transfer_detected",
        transferMatchId: transferMatch.id,
        targetAccountId: transferMatch.account_id ?? null,
        categoryId: null,
        categoryName: null
      };
    }

    if (baseKind === "transfer") {
      return { ...result, status: "needs_review", categoryId: null, categoryName: null };
    }

    return result;
  });
}

export function summarizePreview(rows: ParsedBankRow[]) {
  return rows.reduce(
    (acc, row) => {
      if (row.status === "duplicate") acc.duplicates += 1;
      if (row.status === "error") acc.errors += 1;
      if (row.kind === "transfer") acc.transfers += 1;
      if (row.kind === "income" && row.status !== "duplicate" && row.status !== "error") acc.income += Math.abs(row.amount);
      if (row.kind === "expense" && row.status !== "duplicate" && row.status !== "error") acc.expense += Math.abs(row.amount);
      if (row.status !== "duplicate" && row.status !== "error") acc.willImport += 1;
      return acc;
    },
    { income: 0, expense: 0, transfers: 0, duplicates: 0, errors: 0, willImport: 0 }
  );
}
