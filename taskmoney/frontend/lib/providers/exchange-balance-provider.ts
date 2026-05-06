import { priceProvider } from "@/lib/providers/price-provider";
import type {
  AssetBalance,
  CurrencyCode,
  ExchangeBalanceSource,
  ExchangeEnvironment,
  ExchangeProvider
} from "@/lib/types";

type ExchangeBalanceResult = {
  balances: AssetBalance[];
  source: ExchangeBalanceSource;
  error?: string | null;
};

type BybitResponse = {
  retCode: number;
  retMsg: string;
  result?: {
    list?: Array<{
      accountType?: string;
      coin?: Array<{
        coin: string;
        walletBalance?: string;
        equity?: string;
        usdValue?: string;
      }>;
    }>;
  };
};

const BYBIT_WALLET_BALANCE_ENDPOINT = "/v5/account/wallet-balance";
const BYBIT_UNIFIED_ACCOUNT_QUERY = "accountType=UNIFIED";

function seedFrom(value: string) {
  return value
    .toLowerCase()
    .split("")
    .reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function amount(seed: number, min: number, max: number, precision = 4) {
  const ratio = (seed % 1231) / 1231;
  return Number((min + ratio * (max - min)).toFixed(precision));
}

function numberValue(value: string | number | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(parsed) ? Number(parsed) : 0;
}

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function browserHmacSha256(secret: string, payload: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

async function bybitSignedGet(input: {
  apiKey: string;
  apiSecret: string;
  environment: ExchangeEnvironment;
  endpoint: string;
  query: string;
}) {
  const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("bybit_signed_get", {
      apiKey: input.apiKey,
      apiSecret: input.apiSecret,
      environment: input.environment,
      endpoint: input.endpoint,
      query: input.query
    });
  }

  const baseUrl = input.environment === "testnet" ? "https://api-testnet.bybit.com" : "https://api.bybit.com";
  const timestamp = Date.now().toString();
  const recvWindow = "5000";
  const signature = await browserHmacSha256(input.apiSecret, `${timestamp}${input.apiKey}${recvWindow}${input.query}`);
  const response = await fetch(`${baseUrl}${input.endpoint}?${input.query}`, {
    method: "GET",
    headers: {
      "X-BAPI-API-KEY": input.apiKey,
      "X-BAPI-SIGN": signature,
      "X-BAPI-TIMESTAMP": timestamp,
      "X-BAPI-RECV-WINDOW": recvWindow,
      "X-BAPI-SIGN-TYPE": "2"
    }
  });
  if (!response.ok) {
    throw new Error(`Bybit HTTP ${response.status}`);
  }
  return response.text();
}

function isUnsupportedAccountTypeError(response: BybitResponse) {
  return (
    response.retCode !== 0 &&
    String(response.retMsg).toLowerCase().includes("accounttype") &&
    String(response.retMsg).toLowerCase().includes("unified")
  );
}

async function fetchBybitWalletBalance(input: {
  apiKey: string;
  apiSecret: string;
  environment: ExchangeEnvironment;
  query: string;
  didRetry?: boolean;
}): Promise<BybitResponse> {
  console.info("[TaskMoney][Bybit] Requesting wallet balance", {
    environment: input.environment,
    query: input.query
  });

  const raw = await bybitSignedGet({
    apiKey: input.apiKey,
    apiSecret: input.apiSecret,
    environment: input.environment,
    endpoint: BYBIT_WALLET_BALANCE_ENDPOINT,
    query: input.query
  });
  const data = JSON.parse(raw) as BybitResponse;

  if (isUnsupportedAccountTypeError(data) && input.query !== BYBIT_UNIFIED_ACCOUNT_QUERY && !input.didRetry) {
    console.warn("[TaskMoney][Bybit] accountType unsupported, retrying with UNIFIED", {
      retCode: data.retCode,
      retMsg: data.retMsg
    });
    return fetchBybitWalletBalance({
      ...input,
      query: BYBIT_UNIFIED_ACCOUNT_QUERY,
      didRetry: true
    });
  }

  if (data.retCode !== 0) {
    console.error("[TaskMoney][Bybit] Wallet balance request failed", {
      retCode: data.retCode,
      retMsg: data.retMsg
    });
    throw new Error(data.retMsg || `Bybit retCode ${data.retCode}`);
  }

  console.info("[TaskMoney][Bybit] Wallet balance request succeeded", {
    accounts: data.result?.list?.length ?? 0
  });
  return data;
}

async function fetchBybitBalances(input: {
  accountId: number;
  label: string;
  apiKey: string;
  apiSecret: string;
  environment: ExchangeEnvironment;
  displayCurrency: CurrencyCode;
}): Promise<ExchangeBalanceResult> {
  const now = new Date().toISOString();
  const response = await fetchBybitWalletBalance({
    apiKey: input.apiKey,
    apiSecret: input.apiSecret,
    environment: input.environment,
    query: BYBIT_UNIFIED_ACCOUNT_QUERY
  });

  const coins = response.result?.list?.flatMap((account) => account.coin ?? []) ?? [];
  const symbols = Array.from(new Set(coins.map((coin) => coin.coin.toUpperCase())));
  const prices = await priceProvider.getPrices(symbols);
  const totals = new Map<string, { amount: number; usd: number }>();

  coins.forEach((coin) => {
    const symbol = coin.coin.toUpperCase();
    const amountValue = numberValue(coin.equity ?? coin.walletBalance);
    const usdValue = numberValue(coin.usdValue);
    const existing = totals.get(symbol) ?? { amount: 0, usd: 0 };
    existing.amount += amountValue;
    existing.usd += usdValue || amountValue * (prices[symbol]?.usd ?? 0);
    totals.set(symbol, existing);
  });

  return {
    source: "live",
    balances: Array.from(totals.entries())
      .filter(([, item]) => item.amount > 0 || item.usd > 0)
      .map(([symbol, item]) => ({
        id: `exchange:${input.accountId}:bybit:${symbol}`,
        source_type: "exchange",
        source_id: input.accountId,
        source_name: input.label,
        asset_symbol: symbol,
        asset_name: prices[symbol]?.name ?? symbol,
        amount: Number(item.amount.toFixed(8)),
        price_usd: item.amount > 0 ? Number((item.usd / item.amount).toFixed(8)) : prices[symbol]?.usd ?? 0,
        value_usd: Number(item.usd.toFixed(2)),
        value_display: 0,
        display_currency: input.displayCurrency,
        network: null,
        updated_at: now
      }))
  };
}

const PROVIDER_ASSETS: Record<ExchangeProvider, string[]> = {
  binance: ["BTC", "ETH", "USDT", "BNB"],
  bybit: ["BTC", "ETH", "USDT", "SOL"],
  okx: ["BTC", "ETH", "USDT", "USDC"]
};

function mockBalances(input: {
  accountId: number;
  provider: ExchangeProvider;
  label: string;
  apiKeyHint: string;
  displayCurrency: CurrencyCode;
}): Promise<ExchangeBalanceResult> {
  return priceProvider.getPrices(PROVIDER_ASSETS[input.provider]).then((prices) => ({
    source: "mock",
    balances: PROVIDER_ASSETS[input.provider].map((symbol) => {
      const seed = seedFrom(`${input.provider}:${input.apiKeyHint}:${symbol}`);
      const value =
        symbol === "USDT" || symbol === "USDC"
          ? amount(seed, 0, 25, 2)
          : amount(seed, 0, symbol === "BTC" ? 0.0003 : symbol === "ETH" ? 0.008 : 0.05);
      const price = prices[symbol]?.usd ?? 0;
      return {
        id: `exchange:${input.accountId}:mock:${symbol}`,
        source_type: "exchange",
        source_id: input.accountId,
        source_name: input.label,
        asset_symbol: symbol,
        asset_name: prices[symbol]?.name ?? symbol,
        amount: value,
        price_usd: price,
        value_usd: Number((value * price).toFixed(2)),
        value_display: 0,
        display_currency: input.displayCurrency,
        network: null,
        updated_at: new Date().toISOString()
      };
    })
  }));
}

export const exchangeBalanceProvider = {
  async getBalances(input: {
    accountId: number;
    provider: ExchangeProvider;
    environment: ExchangeEnvironment;
    label: string;
    apiKey: string;
    apiSecret: string;
    apiKeyHint: string;
    displayCurrency: CurrencyCode;
  }): Promise<ExchangeBalanceResult> {
    if (input.provider === "bybit" && input.apiKey && input.apiSecret) {
      return fetchBybitBalances(input);
    }

    return mockBalances(input);
  }
};
