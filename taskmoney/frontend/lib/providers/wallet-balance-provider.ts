import { priceProvider } from "@/lib/providers/price-provider";
import type { AssetBalance, CryptoNetwork, CurrencyCode } from "@/lib/types";

const NATIVE_TOKEN: Record<CryptoNetwork, { symbol: string; name: string; rpcUrls: string[] }> = {
  ethereum: { symbol: "ETH", name: "Ethereum", rpcUrls: ["https://ethereum.publicnode.com", "https://cloudflare-eth.com"] },
  bsc: { symbol: "BNB", name: "BNB", rpcUrls: ["https://bsc-dataseed.binance.org", "https://bsc.publicnode.com"] },
  polygon: { symbol: "MATIC", name: "Polygon", rpcUrls: ["https://polygon-rpc.com", "https://polygon-bor.publicnode.com"] },
  arbitrum: { symbol: "ETH", name: "Ethereum", rpcUrls: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one.publicnode.com"] },
  base: { symbol: "ETH", name: "Ethereum", rpcUrls: ["https://mainnet.base.org", "https://base.publicnode.com"] }
};

export const supportedWalletNetworks: CryptoNetwork[] = ["ethereum", "bsc", "polygon", "arbitrum", "base"];

function weiHexToNativeAmount(hex: string) {
  const wei = BigInt(hex);
  const divisor = BigInt("1000000000000000000");
  const whole = wei / divisor;
  const fraction = wei % divisor;
  const fractionText = fraction.toString().padStart(18, "0").slice(0, 8).replace(/0+$/, "");
  return Number(fractionText ? `${whole.toString()}.${fractionText}` : whole.toString());
}

async function fetchNativeBalance(address: string, rpcUrls: string[]) {
  for (const rpcUrl of rpcUrls) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_getBalance",
          params: [address, "latest"]
        }),
        signal: controller.signal
      });
      window.clearTimeout(timeout);
      if (!response.ok) continue;
      const data = (await response.json()) as { result?: string };
      if (data.result) return weiHexToNativeAmount(data.result);
    } catch {
      window.clearTimeout(timeout);
    }
  }
  throw new Error("Could not fetch wallet balance from public RPC");
}

export const walletBalanceProvider = {
  async getBalances(input: {
    walletId: number;
    label: string;
    address: string;
    networks: CryptoNetwork[];
    displayCurrency: CurrencyCode;
  }): Promise<AssetBalance[]> {
    const now = new Date().toISOString();
    const prices = await priceProvider.getPrices(["ETH", "BNB", "MATIC"]);

    const balances = await Promise.all(input.networks.map(async (network) => {
      const native = NATIVE_TOKEN[network];
      const nativeAmount = await fetchNativeBalance(input.address, native.rpcUrls);
      const nativePrice = prices[native.symbol]?.usd ?? 0;

      return {
        id: `wallet:${input.walletId}:${network}:${native.symbol}`,
        source_type: "wallet",
        source_id: input.walletId,
        source_name: input.label,
        asset_symbol: native.symbol,
        asset_name: native.name,
        amount: nativeAmount,
        price_usd: nativePrice,
        value_usd: Number((nativeAmount * nativePrice).toFixed(2)),
        value_display: 0,
        display_currency: input.displayCurrency,
        network,
        updated_at: now
      } satisfies AssetBalance;
    }));

    return balances.filter((balance) => Number(balance.amount) > 0);
  }
};
