import type { BankPreset, Category, CurrencyCode, Transaction, TransactionType } from "@/lib/types";

export type BankColumnKey = "date" | "amount" | "currency" | "description" | "category" | "operationType";

export type ColumnMapping = Partial<Record<BankColumnKey, string>>;

export type RawBankRow = Record<string, string | number | null>;

export type ParsedBankRow = {
  id: string;
  raw: RawBankRow;
  rawDate: string;
  rawAmount: string;
  rawCurrency: string;
  rawDescription: string;
  rawOperationType: string;
  date: string | null;
  amount: number;
  currency: CurrencyCode;
  description: string;
  operationType: string;
  kind: TransactionType;
  categoryName?: string | null;
  categoryId?: number | null;
  status: "will_import" | "duplicate" | "transfer_detected" | "error" | "needs_review";
  error?: string | null;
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
  willImport: number;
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
