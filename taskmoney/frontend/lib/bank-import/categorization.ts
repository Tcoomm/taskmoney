import type { Category } from "@/lib/types";

const rules: Array<{ category: string; keywords: string[] }> = [
  {
    category: "Продукты",
    keywords: ["пятерочка", "пятёрочка", "магнит", "перекресток", "перекрёсток", "лента", "ашан", "вкусвилл"]
  },
  {
    category: "Транспорт",
    keywords: ["яндекс такси", "yandex taxi", "uber", "метро", "автобус", "транспорт", "каршеринг"]
  },
  {
    category: "Подписки",
    keywords: ["yandex plus", "яндекс плюс", "spotify", "netflix", "apple", "google", "telegram premium", "кино"]
  },
  {
    category: "Покупки",
    keywords: ["ozon", "wildberries", "wb", "marketplace", "avito"]
  },
  {
    category: "Здоровье",
    keywords: ["аптека", "pharmacy", "health"]
  },
  {
    category: "Игры",
    keywords: ["steam", "playstation", "xbox", "epic games"]
  },
  {
    category: "Кафе",
    keywords: ["coffee", "кофе", "restaurant", "ресторан", "kfc", "burger king", "вкусно и точка"]
  },
  {
    category: "Крипта",
    keywords: ["bybit", "binance", "okx", "usdt", "btc", "eth", "crypto"]
  }
];

export function suggestCategory(description: string, categories: Category[]) {
  const normalized = description.toLowerCase();
  const match = rules.find((rule) => rule.keywords.some((keyword) => normalized.includes(keyword)));
  if (!match) return null;
  return categories.find((category) => category.type === "expense" && category.name.toLowerCase() === match.category.toLowerCase()) ?? null;
}

export function categoryRules() {
  return rules;
}
