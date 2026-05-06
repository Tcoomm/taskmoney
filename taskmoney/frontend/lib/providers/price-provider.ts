const MOCK_USD_PRICES: Record<string, { name: string; usd: number }> = {
  BTC: { name: "Bitcoin", usd: 68000 },
  ETH: { name: "Ethereum", usd: 2400 },
  BNB: { name: "BNB", usd: 620 },
  MATIC: { name: "Polygon", usd: 0.72 },
  POL: { name: "Polygon", usd: 0.72 },
  ARB: { name: "Arbitrum", usd: 1.15 },
  USDC: { name: "USD Coin", usd: 1 },
  USDT: { name: "Tether", usd: 1 },
  SOL: { name: "Solana", usd: 150 }
};

const COINGECKO_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  BNB: "binancecoin",
  MATIC: "matic-network",
  POL: "matic-network",
  ARB: "arbitrum",
  USDC: "usd-coin",
  USDT: "tether",
  SOL: "solana"
};

export type AssetPrice = {
  symbol: string;
  name: string;
  usd: number;
};

export const priceProvider = {
  async getPrices(symbols: string[]): Promise<Record<string, AssetPrice>> {
    const normalizedSymbols = Array.from(new Set(symbols.map((symbol) => symbol.toUpperCase())));
    const fallback = normalizedSymbols.reduce<Record<string, AssetPrice>>((acc, symbol) => {
      const normalized = symbol.toUpperCase();
      const price = MOCK_USD_PRICES[normalized] ?? { name: normalized, usd: 0 };
      acc[normalized] = {
        symbol: normalized,
        name: price.name,
        usd: price.usd
      };
      return acc;
    }, {});

    const ids = normalizedSymbols.map((symbol) => COINGECKO_IDS[symbol]).filter(Boolean);
    if (!ids.length) return fallback;

    try {
      const response = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(",")}&vs_currencies=usd`,
        { cache: "no-store" }
      );
      if (!response.ok) return fallback;
      const data = (await response.json()) as Record<string, { usd?: number }>;
      return normalizedSymbols.reduce<Record<string, AssetPrice>>((acc, symbol) => {
        const id = COINGECKO_IDS[symbol];
        const usd = id ? data[id]?.usd : undefined;
        acc[symbol] = {
          ...fallback[symbol],
          usd: Number.isFinite(usd) ? Number(usd) : fallback[symbol].usd
        };
        return acc;
      }, {});
    } catch {
      return fallback;
    }
  }
};
