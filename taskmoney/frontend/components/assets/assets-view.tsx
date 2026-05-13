"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import type { Locale } from "date-fns";
import { AlertTriangle, Eye, Plus, RefreshCcw, ShieldCheck, Trash2 } from "lucide-react";

import {
  CHART_LABEL_MODE_SETTING_KEY,
  LabeledDonutChart,
  normalizeChartLabelMode,
  type ChartLabelMode
} from "@/components/charts/labeled-donut-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingButton } from "@/components/ui/loading-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { getStoredSetting, setStoredSetting } from "@/lib/storage/index";
import type {
  AssetBalance,
  CryptoNetwork,
  CryptoWallet,
  ExchangeAccount,
  ExchangeEnvironment,
  ExchangeProvider,
  FinancialInsight,
  NetWorthSummary
} from "@/lib/types";
import { useAsyncAction } from "@/lib/use-async-action";
import { cn, formatMoney, toNumber } from "@/lib/utils";

type AssetTab = "overview" | "wallets" | "exchanges" | "insights";

const NETWORKS: CryptoNetwork[] = ["ethereum", "bsc", "polygon", "arbitrum", "base"];
const EXCHANGE_PROVIDERS: ExchangeProvider[] = ["binance", "bybit", "okx"];
const EVM_ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const AUTO_REFRESH_STORAGE_KEY = "taskmoney.assets.autoRefreshMs";
const AUTO_REFRESH_INITIALIZED_KEY = "taskmoney.assets.autoRefreshDefaultInitialized";
const AUTO_REFRESH_OPTIONS = [0, 30_000, 60_000, 300_000, 900_000] as const;
type AutoRefreshMs = (typeof AUTO_REFRESH_OPTIONS)[number];

function shortAddress(value: string) {
  return value.length > 14 ? `${value.slice(0, 8)}...${value.slice(-6)}` : value;
}

function lastUpdatedLabel(value: string | null, fallback: string, pattern: string, locale: Locale) {
  return value ? format(new Date(value), pattern, { locale }) : fallback;
}

function sourceTotal(balances: AssetBalance[]) {
  return balances.reduce((sum, balance) => sum + toNumber(balance.value_display), 0);
}

function compactError(value: string) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > 110 ? `${clean.slice(0, 110)}...` : clean;
}

function networkTotals(balances: AssetBalance[]) {
  return balances.reduce<Record<string, number>>((acc, balance) => {
    const key = balance.network ?? "exchange";
    acc[key] = (acc[key] ?? 0) + toNumber(balance.value_display);
    return acc;
  }, {});
}

export function AssetsView() {
  const toast = useToast();
  const [summary, setSummary] = useState<NetWorthSummary | null>(null);
  const [wallets, setWallets] = useState<CryptoWallet[]>([]);
  const [exchanges, setExchanges] = useState<ExchangeAccount[]>([]);
  const [tab, setTab] = useState<AssetTab>("overview");
  const [walletOpen, setWalletOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [autoRefreshing, setAutoRefreshing] = useState(false);
  const [autoRefreshMs, setAutoRefreshMs] = useState<AutoRefreshMs>(30_000);
  const [chartLabelMode, setChartLabelMode] = useState<ChartLabelMode>("off");
  const [error, setError] = useState("");
  const refreshInFlight = useRef(false);
  const { dateLocale, moneyLocale, t } = useI18n();
  const manualRefreshAction = useAsyncAction<boolean>();
  const [walletForm, setWalletForm] = useState({
    label: "",
    address: "",
    networks: ["ethereum"] as CryptoNetwork[]
  });
  const [exchangeForm, setExchangeForm] = useState({
    provider: "binance" as ExchangeProvider,
    environment: "mainnet" as ExchangeEnvironment,
    label: "",
    api_key: "",
    api_secret: "",
    api_key_hint: "",
    read_only_confirmed: false
  });

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const [nextSummary, nextWallets, nextExchanges] = await Promise.all([
        api.assets.summary(),
        api.assets.wallets.list(),
        api.assets.exchanges.list()
      ]);
      setSummary(nextSummary);
      setWallets(nextWallets);
      setExchanges(nextExchanges);
      setError("");
    } catch {
      setError(t.assets.loadError);
    } finally {
      setLoading(false);
    }
  }, [t.assets.loadError]);

  const refreshAll = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (refreshInFlight.current) return false;
      refreshInFlight.current = true;
      if (options.silent) {
        setAutoRefreshing(true);
      } else {
        setBusy(true);
      }
      try {
        const nextSummary = await api.assets.refreshAll();
        const [nextWallets, nextExchanges] = await Promise.all([api.assets.wallets.list(), api.assets.exchanges.list()]);
        setSummary(nextSummary);
        setWallets(nextWallets);
        setExchanges(nextExchanges);
        setError("");
        return true;
      } catch {
        if (!options.silent) setError(t.assets.refreshError);
        return false;
      } finally {
        refreshInFlight.current = false;
        if (options.silent) {
          setAutoRefreshing(false);
        } else {
          setBusy(false);
        }
      }
    },
    [t.assets.refreshError]
  );

  async function refreshBalancesManually() {
    await manualRefreshAction
      .run(async () => {
        const ok = await refreshAll();
        if (!ok) throw new Error(t.assets.refreshError);
        toast.success(t.feedback.balancesUpdated);
        return ok;
      })
      .catch(() => toast.error(t.assets.refreshError));
  }

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  useEffect(() => {
    let cancelled = false;
    async function readSettings() {
      const saved = await getStoredSetting(AUTO_REFRESH_STORAGE_KEY);
      const initialized = await getStoredSetting(AUTO_REFRESH_INITIALIZED_KEY);
      const savedChartLabelMode = await getStoredSetting(CHART_LABEL_MODE_SETTING_KEY);
      const normalized = saved == null || (saved === "0" && initialized !== "true") ? String(30_000) : saved;

      if (normalized !== saved) {
        await setStoredSetting(AUTO_REFRESH_STORAGE_KEY, normalized);
      }
      if (initialized !== "true") {
        await setStoredSetting(AUTO_REFRESH_INITIALIZED_KEY, "true");
      }
      const parsed = Number(normalized);
      if (!cancelled && AUTO_REFRESH_OPTIONS.includes(parsed as AutoRefreshMs)) {
        setAutoRefreshMs(parsed as AutoRefreshMs);
      }
      if (!cancelled) {
        setChartLabelMode(normalizeChartLabelMode(savedChartLabelMode));
      }
    }
    readSettings();
    window.addEventListener("taskmoney-settings-updated", readSettings);
    return () => {
      cancelled = true;
      window.removeEventListener("taskmoney-settings-updated", readSettings);
    };
  }, []);

  useEffect(() => {
    if (!autoRefreshMs || (!wallets.length && !exchanges.length)) return;

    const refreshTimer = window.setInterval(() => {
      if (document.hidden || refreshInFlight.current) return;
      refreshAll({ silent: true });
    }, autoRefreshMs);

    return () => window.clearInterval(refreshTimer);
  }, [autoRefreshMs, exchanges.length, refreshAll, wallets.length]);

  const breakdownChart = useMemo(
    () =>
      summary?.breakdown.map((item) => ({
        name: t.labels.netWorthBreakdown[item.key],
        value: Math.abs(toNumber(item.amount)),
        color: item.color
      })) ?? [],
    [summary, t.labels.netWorthBreakdown]
  );

  async function createWallet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!EVM_ADDRESS_PATTERN.test(walletForm.address.trim())) {
      setError(t.assets.wallets.invalidAddress);
      return;
    }
    setBusy(true);
    try {
      const wallet = await api.assets.wallets.create({
        label: walletForm.label,
        address: walletForm.address.trim(),
        networks: walletForm.networks
      });
      await api.assets.wallets.refresh(wallet.id);
      setWalletOpen(false);
      setWalletForm({ label: "", address: "", networks: ["ethereum"] });
      await loadAssets();
      toast.success(t.feedback.balancesUpdated);
    } catch {
      setError(t.assets.refreshError);
      toast.error(t.assets.refreshError);
    } finally {
      setBusy(false);
    }
  }

  async function createExchange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const account = await api.assets.exchanges.create({
        ...exchangeForm,
        api_key_hint: exchangeForm.label
      });
      await api.assets.exchanges.refresh(account.id);
      setExchangeOpen(false);
      setExchangeForm({
        provider: "binance",
        environment: "mainnet",
        label: "",
        api_key: "",
        api_secret: "",
        api_key_hint: "",
        read_only_confirmed: false
      });
      await loadAssets();
      toast.success(t.feedback.balancesUpdated);
    } catch {
      setError(t.assets.refreshError);
      toast.error(t.assets.refreshError);
    } finally {
      setBusy(false);
    }
  }

  async function refreshWallet(id: number) {
    setBusy(true);
    try {
      await api.assets.wallets.refresh(id);
      await loadAssets();
      toast.success(t.feedback.balancesUpdated);
    } catch {
      setError(t.assets.refreshError);
      toast.error(t.assets.refreshError);
    } finally {
      setBusy(false);
    }
  }

  async function refreshExchange(id: number) {
    setBusy(true);
    try {
      await api.assets.exchanges.refresh(id);
      await loadAssets();
      toast.success(t.feedback.balancesUpdated);
    } catch {
      setError(t.assets.refreshError);
      toast.error(t.assets.refreshError);
    } finally {
      setBusy(false);
    }
  }

  async function deleteWallet(id: number) {
    await api.assets.wallets.delete(id);
    await loadAssets();
    toast.success(t.feedback.deleted);
  }

  async function deleteExchange(id: number) {
    await api.assets.exchanges.delete(id);
    await loadAssets();
    toast.success(t.feedback.deleted);
  }

  function toggleNetwork(network: CryptoNetwork) {
    setWalletForm((current) => {
      const networks = current.networks.includes(network)
        ? current.networks.filter((item) => item !== network)
        : [...current.networks, network];
      return { ...current, networks: networks.length ? networks : [network] };
    });
  }

  function renderInsight(insight: FinancialInsight) {
    const value = insight.value && summary ? formatMoney(insight.value, summary.display_currency, moneyLocale) : "";
    const text = {
      cryptoShare: t.assets.insights.cryptoShare(insight.percent ?? 0),
      exchangeHeavy: t.assets.insights.exchangeHeavy,
      walletHeavy: t.assets.insights.walletHeavy,
      expensesGrowth: t.assets.insights.expensesGrowth(insight.percent ?? 0),
      subscriptionsBurn: t.assets.insights.subscriptionsBurn(value),
      assetConcentration: t.assets.insights.assetConcentration(insight.asset_symbol ?? "", insight.percent ?? 0),
      staleBalances: t.assets.insights.staleBalances,
      debtDrag: t.assets.insights.debtDrag(value)
    }[insight.code];

    return (
      <div key={insight.id} className="flex gap-3 rounded-lg border p-4">
        <div
          className={cn(
            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
            insight.tone === "warning" ? "bg-amber-500/15 text-amber-500" : "bg-muted text-foreground"
          )}
        >
          {insight.tone === "warning" ? <AlertTriangle className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
        </div>
        <p className="text-sm leading-6">{text}</p>
      </div>
    );
  }

  if (loading) {
    return <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">{t.assets.loading}</div>;
  }

  if (!summary) {
    return <div className="rounded-lg border bg-card p-6 text-sm text-destructive">{error || t.assets.loadError}</div>;
  }

  const displayCurrency = summary.display_currency;
  const tabs: Array<{ id: AssetTab; label: string }> = [
    { id: "overview", label: t.assets.tabs.overview },
    { id: "wallets", label: t.assets.tabs.wallets },
    { id: "exchanges", label: t.assets.tabs.exchanges },
    { id: "insights", label: t.assets.tabs.insights }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-md border bg-muted px-3 py-1 text-xs font-medium">
            <Eye className="h-3.5 w-3.5" />
            {t.assets.readOnlyOnly}
          </div>
          <h1 className="text-2xl font-semibold tracking-normal">{t.assets.title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t.assets.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {t.assets.lastUpdated}:{" "}
            {lastUpdatedLabel(summary.last_updated_at, t.assets.neverUpdated, t.common.dateTime, dateLocale)}
          </Badge>
          {autoRefreshing ? <Badge variant="secondary">{t.assets.refreshing}</Badge> : null}
          <LoadingButton
            onClick={refreshBalancesManually}
            disabled={busy || autoRefreshing}
            loading={manualRefreshAction.loading || busy}
            success={manualRefreshAction.success}
            loadingText={t.feedback.updating}
          >
            <RefreshCcw className="h-4 w-4" />
            {t.assets.refreshBalances}
          </LoadingButton>
        </div>
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="flex gap-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 text-primary" />
          <p className="text-sm text-muted-foreground md:hidden">{t.assets.readOnlyShort}</p>
          <p className="hidden text-sm text-muted-foreground md:block">{t.assets.readOnlyDescription}</p>
        </div>
      </div>

      {error ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button key={item.id} type="button" variant={tab === item.id ? "default" : "outline"} size="sm" onClick={() => setTab(item.id)}>
            {item.label}
          </Button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="space-y-6">
          <section className="grid dashboard-grid gap-4">
            <Metric title={t.assets.cards.total} value={formatMoney(summary.total_net_worth, displayCurrency, moneyLocale)} strong />
            <Metric title={t.assets.cards.fiat} value={formatMoney(summary.fiat_total, displayCurrency, moneyLocale)} />
            <Metric title={t.assets.cards.walletCrypto} value={formatMoney(summary.wallet_crypto_total, displayCurrency, moneyLocale)} />
            <Metric title={t.assets.cards.exchangeCrypto} value={formatMoney(summary.exchange_crypto_total, displayCurrency, moneyLocale)} />
            <Metric title={t.assets.cards.debts} value={formatMoney(summary.debts_total, displayCurrency, moneyLocale)} />
            <Metric
              title={t.assets.cards.subscriptions}
              value={formatMoney(summary.subscriptions_monthly_total, displayCurrency, moneyLocale)}
              caption={t.assets.cards.subscriptionsCaption}
            />
          </section>

          <section className="grid gap-4 xl:grid-cols-[1fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>{t.assets.breakdown}</CardTitle>
              </CardHeader>
              <CardContent className={chartLabelMode === "off" ? "h-80" : "h-96"}>
                <LabeledDonutChart
                  currency={displayCurrency}
                  data={breakdownChart}
                  labelMode={chartLabelMode}
                  locale={moneyLocale}
                />
              </CardContent>
            </Card>

            <BalancesTable balances={summary.balances} currency={displayCurrency} />
          </section>
        </div>
      ) : null}

      {tab === "wallets" ? (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h2 className="text-lg font-semibold">{t.assets.wallets.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t.assets.wallets.noPrivateKeys}</p>
            </div>
            <Dialog open={walletOpen} onOpenChange={setWalletOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4" />
                  {t.assets.wallets.add}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl">
                <DialogHeader className="pr-10">
                  <DialogTitle>{t.assets.wallets.addTitle}</DialogTitle>
                  <DialogDescription className="hidden sm:block">{t.assets.wallets.addDescription}</DialogDescription>
                </DialogHeader>
                <form className="space-y-4" onSubmit={createWallet}>
                  <div className="space-y-2">
                    <Label>{t.assets.wallets.label}</Label>
                    <Input value={walletForm.label} onChange={(event) => setWalletForm({ ...walletForm, label: event.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <Label>{t.assets.wallets.address}</Label>
                    <Input
                      value={walletForm.address}
                      onChange={(event) => setWalletForm({ ...walletForm, address: event.target.value })}
                      placeholder="0x..."
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t.assets.wallets.networks}</Label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {NETWORKS.map((network) => (
                        <label key={network} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                          <input type="checkbox" checked={walletForm.networks.includes(network)} onChange={() => toggleNetwork(network)} />
                          {t.labels.cryptoNetwork[network]}
                        </label>
                      ))}
                    </div>
                  </div>
                  <LoadingButton className="w-full" type="submit" disabled={busy} loading={busy} loadingText={t.feedback.saving}>
                    <Plus className="h-4 w-4" />
                    {t.assets.wallets.save}
                  </LoadingButton>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {wallets.length ? (
            <div className="grid gap-4">
              {wallets.map((wallet) => (
                <Card key={wallet.id}>
                  <CardHeader className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                    <div>
                      <CardTitle>{wallet.label}</CardTitle>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">{shortAddress(wallet.address)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <LoadingButton variant="outline" size="sm" disabled={busy} loading={busy} loadingText={t.feedback.updating} onClick={() => refreshWallet(wallet.id)}>
                        <RefreshCcw className="h-4 w-4" />
                        {t.assets.wallets.refresh}
                      </LoadingButton>
                      <Button variant="ghost" size="icon" title={t.assets.wallets.delete} onClick={() => deleteWallet(wallet.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {wallet.networks.map((network) => (
                        <Badge key={network} variant="secondary">{t.labels.cryptoNetwork[network]}</Badge>
                      ))}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Metric title={t.assets.table.value} value={formatMoney(sourceTotal(wallet.balances), displayCurrency, moneyLocale)} compact />
                      <Metric
                        title={t.assets.lastUpdated}
                        value={lastUpdatedLabel(wallet.last_updated_at, t.assets.neverUpdated, t.common.dateShort, dateLocale)}
                        compact
                      />
                      {Object.entries(networkTotals(wallet.balances)).map(([network, amount]) => (
                        <Metric
                          key={network}
                          title={t.labels.cryptoNetwork[network as CryptoNetwork] ?? network}
                          value={formatMoney(amount, displayCurrency, moneyLocale)}
                          compact
                        />
                      ))}
                    </div>
                    <BalancesTable balances={wallet.balances} currency={displayCurrency} dense />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {t.assets.wallets.empty}
            </p>
          )}
        </div>
      ) : null}

      {tab === "exchanges" ? (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h2 className="text-lg font-semibold">{t.assets.exchanges.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t.assets.exchanges.warning}</p>
            </div>
            <Dialog open={exchangeOpen} onOpenChange={setExchangeOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4" />
                  {t.assets.exchanges.add}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl">
                <DialogHeader className="pr-10">
                  <DialogTitle>{t.assets.exchanges.addTitle}</DialogTitle>
                  <DialogDescription className="hidden sm:block">{t.assets.exchanges.addDescription}</DialogDescription>
                </DialogHeader>
                <form className="space-y-4" onSubmit={createExchange}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>{t.assets.exchanges.provider}</Label>
                      <select
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={exchangeForm.provider}
                        onChange={(event) => setExchangeForm({ ...exchangeForm, provider: event.target.value as ExchangeProvider })}
                      >
                        {EXCHANGE_PROVIDERS.map((provider) => (
                          <option key={provider} value={provider}>{t.labels.exchangeProvider[provider]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label>{t.assets.exchanges.environment}</Label>
                      <select
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={exchangeForm.environment}
                        onChange={(event) => setExchangeForm({ ...exchangeForm, environment: event.target.value as ExchangeEnvironment })}
                      >
                        <option value="mainnet">{t.labels.exchangeEnvironment.mainnet}</option>
                        <option value="testnet">{t.labels.exchangeEnvironment.testnet}</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2 sm:col-span-2">
                      <Label>{t.assets.exchanges.label}</Label>
                      <Input
                        value={exchangeForm.label}
                        onChange={(event) =>
                          setExchangeForm({ ...exchangeForm, label: event.target.value, api_key_hint: event.target.value })
                        }
                        placeholder={t.assets.exchanges.connectionPlaceholder}
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>{t.assets.exchanges.apiKey}</Label>
                    <Input
                      value={exchangeForm.api_key}
                      onChange={(event) => setExchangeForm({ ...exchangeForm, api_key: event.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t.assets.exchanges.apiSecret}</Label>
                    <Input
                      type="password"
                      value={exchangeForm.api_secret}
                      onChange={(event) => setExchangeForm({ ...exchangeForm, api_secret: event.target.value })}
                      required={exchangeForm.provider === "bybit"}
                    />
                    <p className="text-xs text-muted-foreground">{t.assets.exchanges.localSecretWarning}</p>
                  </div>
                  <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
                    <input
                      className="mt-1"
                      type="checkbox"
                      checked={exchangeForm.read_only_confirmed}
                      onChange={(event) => setExchangeForm({ ...exchangeForm, read_only_confirmed: event.target.checked })}
                      required
                    />
                    <span>
                      <span className="block font-medium">{t.assets.exchanges.confirm}</span>
                      <span className="mt-1 block text-muted-foreground md:hidden">{t.assets.readOnlyShort}</span>
                      <span className="mt-1 hidden text-muted-foreground md:block">{t.assets.exchanges.warning}</span>
                    </span>
                  </label>
                  <LoadingButton
                    className="w-full"
                    type="submit"
                    disabled={busy || !exchangeForm.read_only_confirmed}
                    loading={busy}
                    loadingText={t.feedback.saving}
                  >
                    <Plus className="h-4 w-4" />
                    {t.assets.exchanges.save}
                  </LoadingButton>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {exchanges.length ? (
            <div className="grid gap-4">
              {exchanges.map((account) => (
                <Card key={account.id}>
                  <CardHeader className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                    <div>
                      <CardTitle>{account.label}</CardTitle>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t.labels.exchangeProvider[account.provider]} · {t.labels.exchangeEnvironment[account.environment]}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Badge variant={account.balance_source === "live" ? "success" : account.balance_source === "mock" ? "warning" : "secondary"}>
                          {t.labels.exchangeBalanceSource[account.balance_source]}
                        </Badge>
                        {account.last_error ? (
                          <Badge variant="danger" title={account.last_error}>
                            {compactError(account.last_error)}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <LoadingButton variant="outline" size="sm" disabled={busy} loading={busy} loadingText={t.feedback.updating} onClick={() => refreshExchange(account.id)}>
                        <RefreshCcw className="h-4 w-4" />
                        {t.assets.exchanges.refresh}
                      </LoadingButton>
                      <Button variant="ghost" size="icon" title={t.assets.exchanges.delete} onClick={() => deleteExchange(account.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <Metric title={t.assets.table.value} value={formatMoney(sourceTotal(account.balances), displayCurrency, moneyLocale)} compact />
                      <Metric
                        title={t.assets.lastUpdated}
                        value={lastUpdatedLabel(account.last_updated_at, t.assets.neverUpdated, t.common.dateShort, dateLocale)}
                        compact
                      />
                      <Metric title={t.assets.readOnlyOnly} value={account.read_only_confirmed ? "OK" : "-"} compact />
                    </div>
                    <BalancesTable balances={account.balances} currency={displayCurrency} dense />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {t.assets.exchanges.empty}
            </p>
          )}
        </div>
      ) : null}

      {tab === "insights" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t.assets.insights.title}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {summary.insights.length ? summary.insights.map(renderInsight) : (
              <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground md:col-span-2">
                {t.assets.insights.empty}
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );

  function BalancesTable({ balances, currency, dense = false }: { balances: AssetBalance[]; currency: typeof displayCurrency; dense?: boolean }) {
    return (
      <section className={cn("rounded-lg border bg-card", dense && "border-dashed bg-transparent")}>
        <div className="p-5">
          <h3 className="text-base font-semibold tracking-normal">{t.assets.allBalances}</h3>
        </div>
        <div className="p-5 pt-0">
          {balances.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.assets.table.source}</TableHead>
                  <TableHead>{t.assets.table.asset}</TableHead>
                  <TableHead>{t.assets.table.network}</TableHead>
                  <TableHead className="text-right">{t.assets.table.amount}</TableHead>
                  <TableHead className="text-right">{t.assets.table.value}</TableHead>
                  <TableHead>{t.assets.table.updated}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {balances.map((balance) => (
                  <TableRow key={balance.id}>
                    <TableCell>{balance.source_name}</TableCell>
                    <TableCell>
                      <p className="font-medium">{balance.asset_symbol}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{balance.asset_name}</p>
                    </TableCell>
                    <TableCell>{balance.network ? t.labels.cryptoNetwork[balance.network] : "-"}</TableCell>
                    <TableCell className="text-right font-mono">{toNumber(balance.amount).toLocaleString()}</TableCell>
                    <TableCell className="text-right font-semibold">{formatMoney(balance.value_display, currency, moneyLocale)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {lastUpdatedLabel(balance.updated_at, t.assets.neverUpdated, t.common.dateShort, dateLocale)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {t.assets.noBalances}
            </p>
          )}
        </div>
      </section>
    );
  }
}

function Metric({ title, value, caption, strong = false, compact = false }: { title: string; value: string; caption?: string; strong?: boolean; compact?: boolean }) {
  if (compact) {
    return (
      <div className="rounded-lg border bg-background p-4">
        <p className="text-sm font-semibold text-muted-foreground">{title}</p>
        <p className="mt-2 text-lg font-semibold">{value}</p>
        {caption ? <p className="mt-1 text-xs text-muted-foreground">{caption}</p> : null}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className={cn("font-semibold", strong ? "text-3xl" : "text-2xl")}>{value}</p>
        {caption ? <p className="mt-1 text-xs text-muted-foreground">{caption}</p> : null}
      </CardContent>
    </Card>
  );
}
