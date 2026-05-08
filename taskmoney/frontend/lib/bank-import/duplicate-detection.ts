import type { ParsedBankRow } from "@/lib/bank-import/types";
import type { Transaction } from "@/lib/types";
import { toNumber } from "@/lib/utils";

export function normalizeDescription(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dayDiff(left: string, right: string) {
  const a = new Date(left).setHours(0, 0, 0, 0);
  const b = new Date(right).setHours(0, 0, 0, 0);
  return Math.abs(a - b) / 86_400_000;
}

export function findDuplicate(row: ParsedBankRow, existing: Transaction[], accountId: number) {
  const description = normalizeDescription(row.description);
  const amount = Math.abs(row.amount);

  return (
    existing.find((transaction) => {
      const transactionDescription = normalizeDescription(transaction.raw_description ?? transaction.description ?? transaction.title);
      return (
        transaction.account_id === accountId &&
        transaction.type === row.kind &&
        transaction.currency === row.currency &&
        dayDiff(transaction.date, row.date ?? "") <= 1 &&
        Math.abs(Math.abs(toNumber(transaction.amount)) - amount) < 0.01 &&
        transactionDescription === description
      );
    }) ?? null
  );
}
