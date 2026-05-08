import type { BankPreset, Category, CurrencyCode, ExchangeRateSource, Transaction, TransactionType } from "@/lib/types";

export type BankColumnKey = "date" | "amount" | "currency" | "description" | "category" | "operationType";

export type ColumnMapping = Partial<Record<BankColumnKey, string>>;

export type RawBankRow = Record<string, unknown>;

export type ExcelBlockDiagnostic = {
  sheetName: string;
  kind: TransactionType;
  format: "4_no_currency" | "5_with_currency" | "transfer_4_with_currency";
  headerRow: number;
  startCol: number;
  columns: {
    date: number;
    category?: number | null;
    amount: number;
    currency?: number | null;
    description: number;
  };
  rowsParsed: number;
  rowsSkipped: number;
  errors: number;
};

export type ParsedBankRow = {
  id: string;
  raw: RawBankRow;
  rawDate: string;
  rawProcessingDate?: string;
  rawAmount: string;
  rawCurrency: string;
  rawDescription: string;
  rawOperationType: string;
  date: string | null;
  processingDate?: string | null;
  amount: number;
  currency: CurrencyCode;
  originalAmount: number;
  originalCurrency: CurrencyCode;
  baseAmount: number;
  baseCurrency: CurrencyCode;
  exchangeRate: number;
  exchangeRateDate?: string | null;
  exchangeRateSource: ExchangeRateSource;
  exchangeRateWarning?: "missing_rate" | "fallback_rate" | "usdt_as_usd" | null;
  description: string;
  operationType: string;
  kind: TransactionType;
  bankName?: string | null;
  operationCode?: string | null;
  mcc?: string | null;
  balanceAfter?: number | null;
  confidence?: number;
  categoryName?: string | null;
  categoryId?: number | null;
  accountId?: number | null;
  status: "will_import" | "duplicate" | "transfer_detected" | "error" | "needs_review";
  error?: string | null;
  dateDiagnostic?: string | null;
  duplicateOfId?: number | null;
  transferMatchId?: number | null;
  targetAccountId?: number | null;
};

export type BankPresetDefinition = {
  id: BankPreset;
  label: string;
  aliases: Record<BankColumnKey, string[]>;
};

export type ImportPreviewSummary = {
  income: number;
  expense: number;
  transfers: number;
  duplicates: number;
  errors: number;
  uncategorized: number;
  willImport: number;
  incomeRows: number;
  expenseRows: number;
  transferRows: number;
  categoriesToCreate: number;
};

export type CommitBankImportInput = {
  bankName: string;
  accountId: number;
  fileName: string;
  fileHash: string;
  rows: ParsedBankRow[];
  categories: Category[];
  existingTransactions: Transaction[];
};

export type CommitBankImportResult = {
  imported: number;
  skippedDuplicates: number;
  detectedTransfers: number;
  errors: number;
};
