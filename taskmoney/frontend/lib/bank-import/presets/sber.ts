import type { BankPresetDefinition } from "@/lib/bank-import/types";

export const sberPreset: BankPresetDefinition = {
  id: "sber",
  label: "Sber",
  aliases: {
    date: ["Дата операции", "Дата", "Дата транзакции"],
    amount: ["Сумма операции", "Сумма", "Сумма в валюте счета"],
    currency: ["Валюта", "Валюта счета"],
    description: ["Описание операции", "Описание", "Назначение платежа"],
    category: ["Категория"],
    operationType: ["Тип операции", "Операция"]
  }
};
