import * as XLSX from "xlsx";

import { findDuplicate } from "@/lib/bank-import/duplicate-detection";
import type { ColumnMapping, ExcelBlockDiagnostic, ParsedBankRow, RawBankRow } from "@/lib/bank-import/types";
import { getConversionQuote } from "@/lib/currency";
import type { Account, Category, CurrencyCode, ExchangeRates, Transaction, TransactionType } from "@/lib/types";

type ParsedExcelBlock = {
  headerRow: number;
  startCol: number;
  kind: TransactionType;
  format: ExcelBlockDiagnostic["format"];
  columns: ExcelBlockDiagnostic["columns"];
};

type DateParseResult = {
  iso: string | null;
  diagnostic: string;
};

const DEFAULT_CATEGORY = "Без категории";
const DAY_MS = 24 * 60 * 60 * 1000;

function cellToString(value: unknown) {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  return String(value).trim();
}

function normalizeText(value: unknown) {
  return cellToString(value)
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeHeader(value: unknown) {
  return normalizeText(value).replace(/[:;]+$/g, "");
}

function isDateHeader(value: unknown) {
  return ["дата", "date"].includes(normalizeHeader(value));
}

function isCategoryHeader(value: unknown) {
  return ["категория", "тип", "category", "type"].includes(normalizeHeader(value));
}

function isAmountHeader(value: unknown) {
  return ["сумма", "сколько", "amount", "sum"].includes(normalizeHeader(value));
}

function isCurrencyHeader(value: unknown) {
  return ["валюта", "currency", "cur"].includes(normalizeHeader(value));
}

function isDescriptionHeader(value: unknown) {
  return ["описание", "комментарий", "comment", "description", "note"].includes(normalizeHeader(value));
}

function getBlockAt(matrix: unknown[][], rowIndex: number, startCol: number): Omit<ParsedExcelBlock, "kind"> | null {
  const row = matrix[rowIndex] ?? [];
  if (!isDateHeader(row[startCol])) return null;

  if (isCategoryHeader(row[startCol + 1]) && isAmountHeader(row[startCol + 2])) {
    if (isCurrencyHeader(row[startCol + 3]) && isDescriptionHeader(row[startCol + 4])) {
      return {
        headerRow: rowIndex,
        startCol,
        format: "5_with_currency",
        columns: {
          date: startCol,
          category: startCol + 1,
          amount: startCol + 2,
          currency: startCol + 3,
          description: startCol + 4
        }
      };
    }

    if (isDescriptionHeader(row[startCol + 3])) {
      return {
        headerRow: rowIndex,
        startCol,
        format: "4_no_currency",
        columns: {
          date: startCol,
          category: startCol + 1,
          amount: startCol + 2,
          currency: null,
          description: startCol + 3
        }
      };
    }
  }

  if (isAmountHeader(row[startCol + 1]) && isCurrencyHeader(row[startCol + 2]) && isDescriptionHeader(row[startCol + 3])) {
    return {
      headerRow: rowIndex,
      startCol,
      format: "transfer_4_with_currency",
      columns: {
        date: startCol,
        category: null,
        amount: startCol + 1,
        currency: startCol + 2,
        description: startCol + 3
      }
    };
  }

  return null;
}

function hasBlockHeaderAt(matrix: unknown[][], rowIndex: number, startCol: number) {
  return Boolean(getBlockAt(matrix, rowIndex, startCol));
}

function kindFromContext(matrix: unknown[][], headerRow: number, startCol: number) {
  for (let rowIndex = Math.max(0, headerRow - 3); rowIndex < headerRow; rowIndex += 1) {
    const direct = normalizeText(matrix[rowIndex]?.[startCol]);
    if (/(перевод|перемещ|transfer|movement)/.test(direct)) return "transfer";
    if (/(расход|expense|spending|cost)/.test(direct)) return "expense";
    if (/(доход|income|revenue|earning)/.test(direct)) return "income";
  }

  const pieces: string[] = [];
  for (let rowIndex = Math.max(0, headerRow - 3); rowIndex <= headerRow; rowIndex += 1) {
    const row = matrix[rowIndex] ?? [];
    for (let col = startCol; col <= startCol + 3; col += 1) {
      pieces.push(normalizeText(row[col]));
    }
  }
  const context = pieces.join(" ");
  const hasTransfer = /(перевод|перемещ|transfer|movement)/.test(context);
  const hasExpense = /(расход|expense|spending|cost)/.test(context);
  const hasIncome = /(доход|income|revenue|earning)/.test(context);
  if (hasTransfer && !hasExpense && !hasIncome) return "transfer";
  if (hasExpense && !hasIncome) return "expense";
  if (hasIncome && !hasExpense) return "income";
  return null;
}

function findExcelBlocks(matrix: unknown[][]): ParsedExcelBlock[] {
  const candidates: Array<ParsedExcelBlock & { inferred: boolean }> = [];

  matrix.forEach((row, rowIndex) => {
    row.forEach((_, startCol) => {
      const block = getBlockAt(matrix, rowIndex, startCol);
      if (!block) return;
      const contextKind = kindFromContext(matrix, rowIndex, startCol);
      candidates.push({
        ...block,
        kind: contextKind ?? (block.format === "transfer_4_with_currency" ? "transfer" : "income"),
        inferred: !contextKind
      });
    });
  });

  const byHeaderRow = new Map<number, Array<ParsedExcelBlock & { inferred: boolean }>>();
  candidates.forEach((candidate) => {
    byHeaderRow.set(candidate.headerRow, [...(byHeaderRow.get(candidate.headerRow) ?? []), candidate]);
  });

  byHeaderRow.forEach((rowCandidates) => {
    const inferred = rowCandidates.filter((candidate) => candidate.inferred).sort((a, b) => a.startCol - b.startCol);
    inferred.forEach((candidate, index) => {
      if (candidate.format === "transfer_4_with_currency") {
        candidate.kind = "transfer";
      } else {
        candidate.kind = index === 0 ? "income" : "expense";
      }
    });
  });

  let fallbackIndex = 0;
  candidates
    .filter((candidate) => candidate.inferred)
    .sort((a, b) => a.headerRow - b.headerRow || a.startCol - b.startCol)
    .forEach((candidate) => {
      const siblings = byHeaderRow.get(candidate.headerRow) ?? [];
      if (siblings.length > 1) return;
      if (candidate.format === "transfer_4_with_currency") {
        candidate.kind = "transfer";
        return;
      }
      candidate.kind = fallbackIndex === 0 ? "income" : "expense";
      fallbackIndex += 1;
    });

  const seen = new Set<string>();
  return candidates
    .filter((candidate) => {
      const key = `${candidate.headerRow}:${candidate.startCol}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(({ inferred: _inferred, ...block }) => block)
    .sort((a, b) => a.headerRow - b.headerRow || a.startCol - b.startCol);
}

function rowHasAnyValue(row: unknown[], block: ParsedExcelBlock) {
  const columns = [
    block.columns.date,
    block.columns.category ?? null,
    block.columns.amount,
    block.columns.currency ?? null,
    block.columns.description
  ].filter((column): column is number => column != null);
  return columns.some((column) => cellToString(row[column]).length > 0);
}

function isSectionSeparator(matrix: unknown[][], rowIndex: number) {
  const row = matrix[rowIndex] ?? [];
  const text = row.map(normalizeText).join(" ");
  return (
    /(доход|расход|перевод|перемещ|income|expense|transfer)/.test(text) &&
    matrix[rowIndex + 1]?.some((_, col) => hasBlockHeaderAt(matrix, rowIndex + 1, col))
  );
}

function rowHasAnyBlockHeader(matrix: unknown[][], rowIndex: number) {
  return matrix[rowIndex]?.some((_, col) => hasBlockHeaderAt(matrix, rowIndex, col)) ?? false;
}

function serialDateToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1) return null;
  const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * DAY_MS);
  return isoFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function isoFromParts(year: number, month: number, day: number) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

const russianMonths: Array<[RegExp, number]> = [
  [/^янв|январ/, 1],
  [/^фев|феврал/, 2],
  [/^мар|март/, 3],
  [/^апр|апрел/, 4],
  [/^ма[йя]/, 5],
  [/^июн/, 6],
  [/^июл/, 7],
  [/^авг|август/, 8],
  [/^сен|сент|сентябр/, 9],
  [/^окт|октябр/, 10],
  [/^ноя|ноябр/, 11],
  [/^дек|декабр/, 12]
];

export function parseExcelDateCell(value: unknown): DateParseResult {
  const original = cellToString(value);
  if (value == null || original === "") {
    return { iso: null, diagnostic: "empty date cell" };
  }

  if (value instanceof Date) {
    const iso = isoFromParts(value.getFullYear(), value.getMonth() + 1, value.getDate());
    return { iso, diagnostic: iso ? `${original} -> ${iso}` : `invalid Date object: ${original}` };
  }

  if (typeof value === "number") {
    const iso = serialDateToIso(value);
    return { iso, diagnostic: iso ? `Excel serial ${value} -> ${iso}` : `invalid Excel serial: ${value}` };
  }

  const clean = original.trim();
  const numeric = clean.replace(",", ".");
  if (/^\d{4,6}(?:\.\d+)?$/.test(numeric)) {
    const serial = Number(numeric);
    const iso = serialDateToIso(serial);
    return { iso, diagnostic: iso ? `Excel serial ${clean} -> ${iso}` : `invalid Excel serial: ${clean}` };
  }

  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const iso = isoFromParts(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    return { iso, diagnostic: iso ? `${clean} -> ${iso}` : `invalid ISO date: ${clean}` };
  }

  const dotMatch = clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (dotMatch) {
    const year = dotMatch[3].length === 2 ? 2000 + Number(dotMatch[3]) : Number(dotMatch[3]);
    const iso = isoFromParts(year, Number(dotMatch[2]), Number(dotMatch[1]));
    return { iso, diagnostic: iso ? `${clean} -> ${iso}` : `invalid dd.mm.yyyy date: ${clean}` };
  }

  const textMatch = normalizeText(clean).match(/^(\d{1,2})\s+([а-яa-z.]+)\s+(\d{2}|\d{4})$/);
  if (textMatch) {
    const monthText = textMatch[2].replace(".", "");
    const month = russianMonths.find(([pattern]) => pattern.test(monthText))?.[1] ?? null;
    const year = textMatch[3].length === 2 ? 2000 + Number(textMatch[3]) : Number(textMatch[3]);
    const iso = month ? isoFromParts(year, month, Number(textMatch[1])) : null;
    return { iso, diagnostic: iso ? `${clean} -> ${iso}` : `unknown month/date: ${clean}` };
  }

  return { iso: null, diagnostic: `unrecognized date: ${clean}` };
}

function parseAmountCell(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = cellToString(value);
  if (!raw) return null;
  const normalized = raw.replace(/[−–—]/g, "-");
  const negative = normalized.includes("(") || normalized.trim().startsWith("-");
  const numeric = normalized
    .replace(/\s+/g, "")
    .replace(/[^\d,.-]/g, "")
    .replace(/(?!^)-/g, "");
  const lastComma = numeric.lastIndexOf(",");
  const lastDot = numeric.lastIndexOf(".");
  const decimalSeparator = lastComma > lastDot ? "," : ".";
  const prepared = decimalSeparator === "," ? numeric.replace(/\./g, "").replace(",", ".") : numeric.replace(/,/g, "");
  const parsed = Number(prepared);
  if (!Number.isFinite(parsed)) return null;
  return negative ? -Math.abs(parsed) : parsed;
}

function parseCurrencyCode(value: unknown, fallback: CurrencyCode): CurrencyCode {
  const normalized = normalizeText(value).replace(/[.\s]/g, "");
  if (!normalized) return fallback;
  if (["rub", "rur", "руб", "рубль", "рубли", "₽"].includes(normalized)) return "RUB";
  if (["usd", "доллар", "доллары", "$"].includes(normalized)) return "USD";
  if (["eur", "евро", "€"].includes(normalized)) return "EUR";
  if (["usdt", "tether", "тезер", "₮"].includes(normalized)) return "USDT";
  if (["cny", "юань", "юани", "¥"].includes(normalized)) return "CNY";
  if (["kzt", "тенге", "₸"].includes(normalized)) return "KZT";
  if (["try", "лира", "₺"].includes(normalized)) return "TRY";
  if (["aed", "дирхам"].includes(normalized)) return "AED";
  if (["gbp", "фунт", "£"].includes(normalized)) return "GBP";
  const upper = normalized.toUpperCase();
  return ["RUB", "USD", "EUR", "USDT", "CNY", "KZT", "TRY", "AED", "GBP"].includes(upper)
    ? (upper as CurrencyCode)
    : fallback;
}

function parseWorkbookRows(workbook: XLSX.WorkBook) {
  const rows: RawBankRow[] = [];
  const diagnostics: ExcelBlockDiagnostic[] = [];

  workbook.SheetNames.forEach((sheetName) => {
    const worksheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: "",
      raw: true,
      blankrows: false
    });
    const blocks = findExcelBlocks(matrix);

    blocks.forEach((block) => {
      const diagnostic: ExcelBlockDiagnostic = {
        sheetName,
        kind: block.kind,
        format: block.format,
        headerRow: block.headerRow + 1,
        startCol: block.startCol + 1,
        columns: {
          date: block.columns.date + 1,
          category: block.columns.category == null ? null : block.columns.category + 1,
          amount: block.columns.amount + 1,
          currency: block.columns.currency == null ? null : block.columns.currency + 1,
          description: block.columns.description + 1
        },
        rowsParsed: 0,
        rowsSkipped: 0,
        errors: 0
      };
      let emptyStreak = 0;
      for (let rowIndex = block.headerRow + 1; rowIndex < matrix.length; rowIndex += 1) {
        if (
          (rowIndex > block.headerRow + 1 && rowHasAnyBlockHeader(matrix, rowIndex)) ||
          hasBlockHeaderAt(matrix, rowIndex, block.startCol) ||
          isSectionSeparator(matrix, rowIndex)
        ) {
          break;
        }
        const row = matrix[rowIndex] ?? [];
        if (!rowHasAnyValue(row, block)) {
          emptyStreak += 1;
          diagnostic.rowsSkipped += 1;
          if (emptyStreak >= 10) break;
          continue;
        }
        emptyStreak = 0;
        const dateValue = row[block.columns.date];
        const amountValue = row[block.columns.amount];
        const dateResult = parseExcelDateCell(dateValue);
        const parsedAmount = parseAmountCell(amountValue);
        if (!dateResult.iso || parsedAmount == null) diagnostic.errors += 1;
        diagnostic.rowsParsed += 1;
        rows.push({
          kind: block.kind,
          operationDate: cellToString(dateValue),
          category: block.kind === "transfer" ? "Переводы" : cellToString(row[block.columns.category ?? -1]) || DEFAULT_CATEGORY,
          amount: cellToString(amountValue),
          currency: block.columns.currency == null ? "" : cellToString(row[block.columns.currency]),
          description: cellToString(row[block.columns.description]),
          __dateValue: dateValue,
          __amountValue: amountValue,
          __currencyValue: block.columns.currency == null ? "" : row[block.columns.currency],
          __blockFormat: block.format,
          __sheetName: sheetName,
          __sourceRow: rowIndex + 1
        });
      }
      diagnostics.push(diagnostic);
    });
  });

  return {
    rows,
    headers: ["date", "category", "amount", "currency", "description"],
    diagnostics
  };
}

export async function parseBankFile(file: File) {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".pdf") || file.type === "application/pdf") {
    throw new Error("PDF import is disabled. Upload .xlsx or .csv.");
  }
  if (!/\.(xlsx|xls|csv)$/i.test(lowerName) && file.type !== "text/csv") {
    throw new Error("Only Excel .xlsx/.xls and CSV files are supported.");
  }

  const buffer = await file.arrayBuffer();
  const hash = await hashFile(buffer);
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  const { rows, headers, diagnostics } = parseWorkbookRows(workbook);
  return { rows, headers, diagnostics, hash, fileType: lowerName.endsWith(".csv") ? ("csv" as const) : ("xlsx" as const) };
}

export async function hashFile(buffer: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function readCell(row: RawBankRow, column: string) {
  const value = row[column];
  return value == null ? "" : String(value).trim();
}

function exactCategory(categories: Category[], name: string, kind: TransactionType) {
  const key = normalizeText(name);
  return categories.find((category) => category.type === kind && normalizeText(category.name) === key) ?? null;
}

export function buildPreview(input: {
  rows: RawBankRow[];
  mapping?: ColumnMapping;
  account: Account;
  categories: Category[];
  existingTransactions: Transaction[];
  defaultCurrency: CurrencyCode;
  baseCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
  treatUsdtAsUsd?: boolean;
}) {
  return input.rows.map((row, index): ParsedBankRow => {
    const rawKind = readCell(row, "kind");
    const kind: TransactionType = rawKind === "income" || rawKind === "expense" || rawKind === "transfer" ? rawKind : "expense";
    const dateResult = parseExcelDateCell(row.__dateValue ?? row.operationDate);
    const rawAmountValue = row.__amountValue ?? row.amount;
    const parsedAmount = parseAmountCell(rawAmountValue);
    const originalAmount = parsedAmount == null ? 0 : Math.abs(parsedAmount);
    const originalCurrency = parseCurrencyCode(row.__currencyValue ?? row.currency, input.defaultCurrency);
    const rawCategory = kind === "transfer" ? "Переводы" : readCell(row, "category") || DEFAULT_CATEGORY;
    const categoryName = rawCategory.trim() || DEFAULT_CATEGORY;
    const rawDescription = readCell(row, "description");
    const title = categoryName || rawDescription || DEFAULT_CATEGORY;
    const category = kind === "transfer" ? null : exactCategory(input.categories, categoryName, kind);
    const quote = getConversionQuote(originalCurrency, input.baseCurrency, input.exchangeRates, {
      treatUsdtAsUsd: input.treatUsdtAsUsd
    });
    const baseAmount = Number((originalAmount * quote.rate).toFixed(2));

    let status: ParsedBankRow["status"] = quote.missing ? "needs_review" : "will_import";
    let error: string | null = quote.missing ? "Missing exchange rate" : null;
    if (!dateResult.iso) {
      status = "error";
      error = "Date error";
    } else if (parsedAmount == null) {
      status = "error";
      error = "Amount error";
    }

    const result: ParsedBankRow = {
      id: `${readCell(row, "__sheetName") || "sheet"}-${readCell(row, "__sourceRow") || index}-${kind}`,
      raw: row,
      rawDate: readCell(row, "operationDate"),
      rawProcessingDate: "",
      rawAmount: readCell(row, "amount"),
      rawCurrency: readCell(row, "currency"),
      rawDescription,
      rawOperationType: kind,
      date: dateResult.iso,
      processingDate: null,
      amount: kind === "expense" ? -originalAmount : originalAmount,
      currency: originalCurrency,
      originalAmount,
      originalCurrency,
      baseAmount,
      baseCurrency: input.baseCurrency,
      exchangeRate: quote.rate,
      exchangeRateDate: quote.date,
      exchangeRateSource: quote.source,
      exchangeRateWarning: quote.warning as ParsedBankRow["exchangeRateWarning"],
      description: rawDescription,
      operationType: kind,
      kind,
      bankName: null,
      operationCode: null,
      mcc: null,
      balanceAfter: null,
      confidence: status === "error" ? 0.2 : 1,
      categoryName,
      categoryId: category?.id ?? null,
      accountId: kind === "transfer" ? null : input.account.id,
      status,
      error,
      dateDiagnostic: dateResult.diagnostic,
      duplicateOfId: null,
      transferMatchId: null,
      targetAccountId: null
    };

    if (result.status === "error") return result;

    const duplicate = findDuplicate(result, input.existingTransactions, input.account.id);
    if (duplicate) {
      return { ...result, status: "duplicate", duplicateOfId: duplicate.id };
    }

    return result;
  });
}

export function summarizePreview(rows: ParsedBankRow[]) {
  const categoriesToCreate = new Set<string>();
  const summary = rows.reduce(
    (acc, row) => {
      if (row.status === "duplicate") acc.duplicates += 1;
      if (row.status === "error") acc.errors += 1;
      if (row.kind === "income" && row.status !== "duplicate" && row.status !== "error") acc.incomeRows += 1;
      if (row.kind === "expense" && row.status !== "duplicate" && row.status !== "error") acc.expenseRows += 1;
      if (row.kind === "transfer" && row.status !== "duplicate" && row.status !== "error") acc.transferRows += 1;
      if (row.status !== "duplicate" && row.status !== "error") acc.willImport += 1;
      if (row.kind !== "transfer" && row.status !== "duplicate" && row.status !== "error" && !row.categoryId && row.categoryName) {
        categoriesToCreate.add(`${row.kind}:${normalizeText(row.categoryName)}`);
      }
      if (row.kind === "income" && row.status !== "duplicate" && row.status !== "error") acc.income += Math.abs(row.amount);
      if (row.kind === "expense" && row.status !== "duplicate" && row.status !== "error") acc.expense += Math.abs(row.amount);
      if (row.kind === "transfer" && row.status !== "duplicate" && row.status !== "error") acc.transfers += Math.abs(row.amount);
      if (row.kind !== "transfer" && row.status !== "duplicate" && row.status !== "error" && !row.categoryId) acc.uncategorized += 1;
      return acc;
    },
    {
      income: 0,
      expense: 0,
      transfers: 0,
      duplicates: 0,
      errors: 0,
      uncategorized: 0,
      willImport: 0,
      incomeRows: 0,
      expenseRows: 0,
      transferRows: 0,
      categoriesToCreate: 0
    }
  );
  summary.categoriesToCreate = categoriesToCreate.size;
  return summary;
}
