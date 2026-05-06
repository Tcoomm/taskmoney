import type { BankPresetDefinition } from "@/lib/bank-import/types";

export const tinkoffPreset: BankPresetDefinition = {
  id: "tinkoff",
  label: "T-Bank",
  aliases: {
    date: ["Дата операции", "Дата платежа", "Дата", "operationDate"],
    amount: ["Сумма операции", "Сумма", "Сумма платежа", "amount"],
    currency: ["Валюта операции", "Валюта", "currency"],
    description: ["Описание", "Назначение платежа", "Точка", "merchantName"],
    category: ["Категория", "category"],
    operationType: ["Тип операции", "Статус", "operationType"]
  }
};
