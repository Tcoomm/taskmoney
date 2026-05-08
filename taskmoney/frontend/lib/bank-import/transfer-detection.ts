import type { ParsedBankRow } from "@/lib/bank-import/types";
import type { Transaction } from "@/lib/types";
import { toNumber } from "@/lib/utils";

const transferKeywords = [
  "перевод между своими счетами",
  "перевод себе",
  "перевод на свой счет",
  "перевод на свою карту",
  "перевод с моей карты",
  "между счетами",
  "пополнение с другого счета",
  "пополнение своей карты",
  "внутрибанковский перевод",
  "сбп себе",
  "система быстрых платежей",
  "перевод через сбп",
  "перевод по номеру телефона",
  "перевод клиенту",
  "card2card",
  "c2c",
  "пополнение",
  "вывод на карту",
  "internal transfer",
  "own account transfer",
  "transfer between own accounts",
  "card to card",
  "top up",
  "withdrawal to card"
];

function hasTransferKeyword(value: string) {
  const normalized = value.toLowerCase();
  return transferKeywords.some((keyword) => normalized.includes(keyword));
}

function dateDiffDays(left: string, right: string) {
  const a = new Date(left).setHours(0, 0, 0, 0);
  const b = new Date(right).setHours(0, 0, 0, 0);
  return Math.abs(a - b) / 86_400_000;
}

function oppositeKinds(left: ParsedBankRow, right: Transaction) {
  return (left.amount < 0 && right.type === "income") || (left.amount > 0 && right.type === "expense");
}

export function findPossibleTransfer(row: ParsedBankRow, existing: Transaction[], accountId: number) {
  if (!row.date) return null;
  if (row.kind === "transfer") {
    return (
      existing.find(
        (transaction) =>
          transaction.account_id !== accountId &&
          transaction.currency === row.currency &&
          Math.abs(Math.abs(toNumber(transaction.amount)) - Math.abs(row.amount)) < 0.01 &&
          dateDiffDays(transaction.date, row.date ?? "") <= 2
      ) ?? null
    );
  }
  const rowLooksTransfer = hasTransferKeyword(`${row.description} ${row.operationType}`);

  return (
    existing.find((transaction) => {
      if (!transaction.account_id || transaction.account_id === accountId) return false;
      if (transaction.type === "transfer") return false;
      const transactionLooksTransfer = hasTransferKeyword(
        `${transaction.raw_description ?? ""} ${transaction.description ?? ""} ${transaction.title}`
      );
      return (
        oppositeKinds(row, transaction) &&
        transaction.currency === row.currency &&
        Math.abs(Math.abs(toNumber(transaction.amount)) - Math.abs(row.amount)) < 0.01 &&
        dateDiffDays(transaction.date, row.date ?? "") <= 2 &&
        (rowLooksTransfer || transactionLooksTransfer)
      );
    }) ?? null
  );
}

export function looksLikeTransfer(description: string) {
  return hasTransferKeyword(description);
}
