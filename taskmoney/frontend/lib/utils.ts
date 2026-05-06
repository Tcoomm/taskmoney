import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

import { formatCurrency } from "@/lib/currency";
import type { CurrencyCode } from "@/lib/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(value: number | string, currency: CurrencyCode = "RUB", locale = "ru-RU") {
  return formatCurrency(value, currency, locale);
}

export function toNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined) {
    return 0;
  }
  const numberValue = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(numberValue) ? numberValue : 0;
}
