import type { BankPresetDefinition } from "@/lib/bank-import/types";

export const genericPreset: BankPresetDefinition = {
  id: "generic",
  label: "Generic CSV",
  aliases: {
    date: ["date", "дата", "дата операции", "operation date", "transaction date"],
    amount: ["amount", "сумма", "сумма операции", "transaction amount"],
    currency: ["currency", "валюта"],
    description: ["description", "описание", "назначение", "merchant", "details"],
    category: ["category", "категория"],
    operationType: ["type", "тип", "тип операции", "operation type"]
  }
};
