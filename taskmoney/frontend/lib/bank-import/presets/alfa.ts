import type { BankPresetDefinition } from "@/lib/bank-import/types";

export const alfaPreset: BankPresetDefinition = {
  id: "alfa",
  label: "Alfa",
  aliases: {
    date: ["Дата", "Дата операции", "Дата проводки"],
    amount: ["Сумма", "Сумма операции", "Сумма в валюте операции"],
    currency: ["Валюта", "Валюта операции"],
    description: ["Описание", "Описание операции", "Контрагент"],
    category: ["Категория"],
    operationType: ["Тип", "Тип операции", "Доход/расход"]
  }
};
