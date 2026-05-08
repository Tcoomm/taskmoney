import type { Category } from "@/lib/types";

export const CATEGORY_TYPE_COLORS = {
  income: "#10b981",
  expense: "#f43f5e"
} satisfies Record<Category["type"], string>;

const CATEGORY_PALETTE = [
  "#22c55e",
  "#38bdf8",
  "#a78bfa",
  "#fb7185",
  "#f97316",
  "#facc15",
  "#2dd4bf",
  "#60a5fa",
  "#f472b6",
  "#84cc16",
  "#e879f9",
  "#14b8a6",
  "#f59e0b",
  "#818cf8",
  "#ef4444",
  "#06b6d4"
];

const STALE_DEFAULT_COLORS = new Set(["#737373", "#808080", "#888888"]);

export function normalizeCategoryName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/gi, "");
}

export function categoryDisplayColor(category: Pick<Category, "name" | "type" | "color">) {
  const color = category.color?.trim().toLowerCase();
  const shouldRegenerate =
    !color || STALE_DEFAULT_COLORS.has(color) || (category.type === "income" && color === "#22c55e");

  if (!shouldRegenerate) return category.color;

  const key = `${category.type}:${normalizeCategoryName(category.name)}`;
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return CATEGORY_PALETTE[hash % CATEGORY_PALETTE.length];
}
