import type { CurrencyCode, ExchangeRates } from "@/lib/types";

export const SUPPORTED_CURRENCIES: Array<{ code: CurrencyCode; label: string; symbol: string }> = [
  { code: "RUB", label: "Российский рубль", symbol: "₽" },
  { code: "USD", label: "Доллар США", symbol: "$" },
  { code: "EUR", label: "Евро", symbol: "€" },
  { code: "CNY", label: "Китайский юань", symbol: "¥" },
  { code: "KZT", label: "Казахстанский тенге", symbol: "₸" },
  { code: "TRY", label: "Турецкая лира", symbol: "₺" },
  { code: "AED", label: "Дирхам ОАЭ", symbol: "د.إ" },
  { code: "GBP", label: "Британский фунт", symbol: "£" }
];

const CBR_XML_URL = "https://www.cbr.ru/scripts/XML_daily.asp";
const CBR_JSON_FALLBACK_URL = "https://www.cbr-xml-daily.ru/daily_json.js";

export function createFallbackRates(): ExchangeRates {
  return {
    base: "RUB",
    display_currency: "RUB",
    date: null,
    updated_at: null,
    source: "fallback",
    rates: {
      RUB: { code: "RUB", nominal: 1, value: 1, name: "Российский рубль" },
      USD: { code: "USD", nominal: 1, value: 92, name: "Доллар США" },
      EUR: { code: "EUR", nominal: 1, value: 100, name: "Евро" },
      CNY: { code: "CNY", nominal: 1, value: 12.7, name: "Китайский юань" },
      KZT: { code: "KZT", nominal: 100, value: 18, name: "Казахстанский тенге" },
      TRY: { code: "TRY", nominal: 10, value: 28, name: "Турецкая лира" },
      AED: { code: "AED", nominal: 1, value: 25, name: "Дирхам ОАЭ" },
      GBP: { code: "GBP", nominal: 1, value: 118, name: "Британский фунт" }
    }
  };
}

function rubPerUnit(currency: CurrencyCode, exchangeRates: ExchangeRates) {
  const rate = exchangeRates.rates[currency] ?? createFallbackRates().rates[currency];
  return rate.value / rate.nominal;
}

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  exchangeRates: ExchangeRates
) {
  if (from === to) return amount;
  const rubAmount = amount * rubPerUnit(from, exchangeRates);
  return rubAmount / rubPerUnit(to, exchangeRates);
}

export function formatCurrency(value: number | string, currency: CurrencyCode, locale = "ru-RU") {
  const amount = typeof value === "string" ? Number(value) : value;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "KZT" ? 0 : 2
  }).format(Number.isFinite(amount) ? amount : 0);
}

function cbrDateToIso(value: string | null) {
  if (!value) return null;
  const match = value.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (!match) return value;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function parseNumber(value: string) {
  return Number(value.replace(",", ".").replace(/\s/g, ""));
}

function parseCbrXml(xmlText: string): ExchangeRates {
  const document = new DOMParser().parseFromString(xmlText, "application/xml");
  const parseError = document.querySelector("parsererror");
  if (parseError) {
    throw new Error("Could not parse CBR XML");
  }
  const rates = createFallbackRates();
  const root = document.querySelector("ValCurs");
  rates.date = cbrDateToIso(root?.getAttribute("Date") ?? null);
  rates.updated_at = new Date().toISOString();
  rates.source = "cbr.ru";

  document.querySelectorAll("Valute").forEach((node) => {
    const code = node.querySelector("CharCode")?.textContent?.trim() as CurrencyCode | undefined;
    if (!code || !SUPPORTED_CURRENCIES.some((item) => item.code === code)) return;
    const nominal = parseNumber(node.querySelector("Nominal")?.textContent ?? "1");
    const value = parseNumber(node.querySelector("Value")?.textContent ?? "0");
    const name = node.querySelector("Name")?.textContent?.trim() ?? code;
    if (value > 0) {
      rates.rates[code] = { code, nominal, value, name };
    }
  });

  return rates;
}

type FallbackJson = {
  Date?: string;
  Valute?: Record<string, { CharCode: string; Nominal: number; Value: number; Name: string }>;
};

function parseFallbackJson(data: FallbackJson): ExchangeRates {
  const rates = createFallbackRates();
  rates.date = data.Date ? data.Date.slice(0, 10) : null;
  rates.updated_at = new Date().toISOString();
  rates.source = "cbr-xml-daily.ru";
  Object.values(data.Valute ?? {}).forEach((item) => {
    const code = item.CharCode as CurrencyCode;
    if (!SUPPORTED_CURRENCIES.some((currency) => currency.code === code)) return;
    rates.rates[code] = {
      code,
      nominal: item.Nominal,
      value: item.Value,
      name: item.Name
    };
  });
  return rates;
}

export async function fetchCbrRates(): Promise<ExchangeRates> {
  try {
    const response = await fetch(CBR_XML_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`CBR responded with status ${response.status}`);
    }
    return parseCbrXml(await response.text());
  } catch {
    const fallback = await fetch(CBR_JSON_FALLBACK_URL, { cache: "no-store" });
    if (!fallback.ok) {
      throw new Error(`Could not update CBR rates: ${fallback.status}`);
    }
    return parseFallbackJson((await fallback.json()) as FallbackJson);
  }
}
