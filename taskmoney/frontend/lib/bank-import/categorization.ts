import type { Category, TransactionType } from "@/lib/types";

const rules: Array<{ category: string; keywords: string[]; type?: Category["type"] }> = [
  {
    category: "Продукты",
    keywords: [
      "пятерочка",
      "пятёрочка",
      "pyaterochka",
      "magnit",
      "магнит",
      "perekrestok",
      "перекресток",
      "перекрёсток",
      "spar",
      "лента",
      "ашан",
      "вкусвилл",
      "jola market",
      "продукты"
    ]
  },
  {
    category: "Кафе и рестораны",
    keywords: [
      "кофе",
      "coffee",
      "cafe",
      "кафе",
      "ресторан",
      "restaurant",
      "kfc",
      "burger king",
      "вкусно и точка",
      "додо",
      "dodo",
      "bufet",
      "stantsiya stritfud",
      "dobrolanch",
      "рестик",
      "шава",
      "суши",
      "общепит"
    ]
  },
  {
    category: "Транспорт",
    keywords: ["transport", "transport_marij", "автобус", "метро", "проезд", "билет", "билеты", "такси", "taxi", "yandex*go", "yandex go", "uber", "каршеринг"]
  },
  {
    category: "Такси",
    keywords: ["яндекс такси", "yandex taxi", "yandex*4121*go", "yandex go", "uber", "такси", "taxi"]
  },
  {
    category: "Связь",
    keywords: ["мегафон", "megafon", "мтс", "mts", "билайн", "beeline", "теле2", "tele2", "ростелеком", "rostelecom"]
  },
  {
    category: "Подписки",
    keywords: ["yandex plus", "яндекс плюс", "spotify", "netflix", "apple", "google", "telegram premium", "kinopoisk", "wink", "облако"]
  },
  {
    category: "Маркетплейсы",
    keywords: ["ozon", "wildberries", "wb", "avito", "marketplace", "aliexpress", "сбермегамаркет"]
  },
  {
    category: "Электроника",
    keywords: ["dns", "mvideo", "мвидео", "eldorado", "эльдорадо", "citilink", "ситилинк", "техника", "ноут", "переходник"]
  },
  {
    category: "Здоровье",
    keywords: ["аптека", "apteka", "pharmacy", "maksavit", "health"]
  },
  {
    category: "Дом и ремонт",
    keywords: ["megastroy", "леруа", "leroy", "obi", "стройка", "ремонт"]
  },
  {
    category: "Развлечения",
    keywords: ["steam", "playstation", "xbox", "epic games", "cinema", "кино"]
  },
  {
    category: "Крипта",
    keywords: ["bybit", "binance", "okx", "crypto", "usdt", "btc", "eth"]
  },
  {
    category: "Алкоголь",
    keywords: ["bristol", "красное&белое", "krasnoe", "kb"]
  },
  {
    category: "Комиссии",
    keywords: ["комиссия", "плата за обслуживание", "service fee"]
  },
  {
    category: "Переводы",
    keywords: ["перевод", "сбп", "transfer", "card2card", "c2c"]
  },
  {
    category: "Возвраты",
    type: "income",
    keywords: ["возврат", "refund", "cashback", "кэшбэк", "кешбэк"]
  },
  {
    category: "Зарплата",
    type: "income",
    keywords: ["зарплата", "ворк", "работа", "зп", "стартовый капитал"]
  },
  {
    category: "Подарки",
    type: "income",
    keywords: ["подарок", "подарки"]
  },
  {
    category: "Долги",
    keywords: ["долг", "должен", "долги"]
  },
  {
    category: "Прочее",
    keywords: ["прочее", "хз", "прочие"]
  }
];

const mccMap: Record<string, string> = {
  "5411": "Продукты",
  "5812": "Кафе и рестораны",
  "5814": "Кафе и рестораны",
  "4111": "Транспорт",
  "4131": "Транспорт",
  "4121": "Такси",
  "4814": "Связь",
  "5912": "Здоровье",
  "5732": "Электроника",
  "5734": "Электроника",
  "5921": "Алкоголь"
};

function preferredType(kind?: TransactionType, fallback?: Category["type"]) {
  if (fallback) return fallback;
  return kind === "income" ? "income" : "expense";
}

export function suggestCategory(description: string, categories: Category[], kind: TransactionType = "expense", mcc?: string | null) {
  const normalized = description.toLowerCase();
  const defaultType = preferredType(kind);
  const byCategoryName =
    categories.find((category) => category.type === defaultType && normalized.includes(category.name.toLowerCase())) ??
    categories.find((category) => normalized.includes(category.name.toLowerCase()));
  if (byCategoryName) return byCategoryName;

  const mccCategory = mcc ? mccMap[mcc.replace(/\D/g, "")] : null;
  const match = mccCategory
    ? { category: mccCategory, type: undefined as Category["type"] | undefined }
    : rules.find((rule) => rule.keywords.some((keyword) => normalized.includes(keyword)));
  if (!match) return null;
  const type = preferredType(kind, match.type);
  return (
    categories.find((category) => category.type === type && category.name.toLowerCase() === match.category.toLowerCase()) ??
    categories.find((category) => category.name.toLowerCase() === match.category.toLowerCase()) ??
    null
  );
}

export function categoryRules() {
  return rules;
}
