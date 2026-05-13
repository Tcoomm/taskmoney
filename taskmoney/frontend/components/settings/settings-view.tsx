"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCcw, Trash2 } from "lucide-react";

import {
  CHART_LABEL_MODE_SETTING_KEY,
  CHART_LABEL_MODES,
  normalizeChartLabelMode,
  type ChartLabelMode
} from "@/components/charts/labeled-donut-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BASE_CURRENCIES } from "@/lib/currency";
import { useI18n } from "@/lib/i18n";
import { storage } from "@/lib/storage";
import { getStoredSetting, setStoredSetting } from "@/lib/storage/index";
import type { CurrencyCode } from "@/lib/types";

const DELETE_PHRASE = "УДАЛИТЬ";
const SUBSCRIPTIONS_SETTING_KEY = "taskmoney.subscriptions.enabled";
const ASSET_AUTO_REFRESH_KEY = "taskmoney.assets.autoRefreshMs";
const ASSET_AUTO_REFRESH_INITIALIZED_KEY = "taskmoney.assets.autoRefreshDefaultInitialized";
const autoRefreshOptions = ["30000", "60000", "300000", "900000", "0"] as const;

export function SettingsView() {
  const { t } = useI18n();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [subscriptionsEnabled, setSubscriptionsEnabled] = useState(false);
  const [autoRefreshMs, setAutoRefreshMs] = useState<(typeof autoRefreshOptions)[number]>("30000");
  const [chartLabelMode, setChartLabelMode] = useState<ChartLabelMode>("off");
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>("RUB");
  const { language, setLanguage } = useI18n();

  useEffect(() => {
    Promise.all([
      getStoredSetting(SUBSCRIPTIONS_SETTING_KEY),
      getStoredSetting(ASSET_AUTO_REFRESH_KEY),
      getStoredSetting(ASSET_AUTO_REFRESH_INITIALIZED_KEY),
      getStoredSetting(CHART_LABEL_MODE_SETTING_KEY),
      storage.currency.getSettings()
    ])
      .then(async ([subscriptions, refresh, refreshInitialized, savedChartLabelMode, currencySettings]) => {
        setSubscriptionsEnabled(subscriptions === "true");
        setChartLabelMode(normalizeChartLabelMode(savedChartLabelMode));
        setDisplayCurrency(currencySettings.displayCurrency);
        const normalizedRefresh =
          refresh == null || (refresh === "0" && refreshInitialized !== "true") ? "30000" : refresh;

        if (normalizedRefresh !== refresh) {
          await setStoredSetting(ASSET_AUTO_REFRESH_KEY, normalizedRefresh);
        }
        if (refreshInitialized !== "true") {
          await setStoredSetting(ASSET_AUTO_REFRESH_INITIALIZED_KEY, "true");
        }
        if (autoRefreshOptions.includes(normalizedRefresh as (typeof autoRefreshOptions)[number])) {
          setAutoRefreshMs(normalizedRefresh as (typeof autoRefreshOptions)[number]);
        }
      })
      .catch(() => setStatus(t.controls.actionFailed));
  }, [t.controls.actionFailed]);

  async function updateSubscriptionsEnabled(value: boolean) {
    setSubscriptionsEnabled(value);
    await setStoredSetting(SUBSCRIPTIONS_SETTING_KEY, String(value));
    window.dispatchEvent(new Event("taskmoney-settings-updated"));
  }

  async function updateAutoRefresh(value: (typeof autoRefreshOptions)[number]) {
    setAutoRefreshMs(value);
    await setStoredSetting(ASSET_AUTO_REFRESH_KEY, value);
    window.dispatchEvent(new Event("taskmoney-settings-updated"));
  }

  async function updateChartLabelMode(value: ChartLabelMode) {
    setChartLabelMode(value);
    await setStoredSetting(CHART_LABEL_MODE_SETTING_KEY, value);
    window.dispatchEvent(new Event("taskmoney-settings-updated"));
  }

  async function updateDisplayCurrency(value: CurrencyCode) {
    setDisplayCurrency(value);
    await storage.currency.setDisplayCurrency(value);
    window.location.reload();
  }

  async function resetAllData() {
    if (phrase !== DELETE_PHRASE) return;
    setBusy(true);
    setStatus("");
    try {
      await storage.resetLocalData();
      window.location.href = "/dashboard";
    } catch {
      setStatus(t.controls.actionFailed);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-normal">{t.settings.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.settings.subtitle}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.localPreferences}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="rounded-md border bg-background/60 p-3">
            <p className="text-sm font-medium">{t.settings.language}</p>
            <select
              className="mt-3 h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={language}
              onChange={(event) => setLanguage(event.target.value as typeof language)}
            >
              <option value="ru">RU</option>
              <option value="en">EN</option>
            </select>
          </div>
          <div className="rounded-md border bg-background/60 p-3">
            <p className="text-sm font-medium">{t.settings.currency}</p>
            <select
              className="mt-3 h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={displayCurrency}
              onChange={(event) => updateDisplayCurrency(event.target.value as CurrencyCode)}
            >
              {BASE_CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{t.settings.currencyDescription}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.features}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Label className="flex items-start gap-3 rounded-md border bg-background/60 p-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-foreground"
              checked={subscriptionsEnabled}
              onChange={(event) => updateSubscriptionsEnabled(event.target.checked)}
            />
            <span>
              <span className="block text-sm font-medium">{t.settings.enableSubscriptions}</span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">{t.settings.enableSubscriptionsDescription}</span>
            </span>
          </Label>
          <div className="rounded-md border bg-background/60 p-3">
            <div className="flex items-center gap-2">
              <RefreshCcw className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm font-medium">{t.settings.assetAutoRefresh}</p>
            </div>
            <select
              className="mt-3 h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={autoRefreshMs}
              onChange={(event) => updateAutoRefresh(event.target.value as (typeof autoRefreshOptions)[number])}
            >
              {autoRefreshOptions.map((value) => (
                <option key={value} value={value}>
                  {t.assets.autoRefreshOptions[Number(value) as keyof typeof t.assets.autoRefreshOptions] ?? t.settings.manualOnly}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{t.settings.assetAutoRefreshDescription}</p>
          </div>
          <div className="rounded-md border bg-background/60 p-3">
            <p className="text-sm font-medium">{t.settings.showChartLabels}</p>
            <select
              className="mt-3 h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={chartLabelMode}
              onChange={(event) => updateChartLabelMode(event.target.value as ChartLabelMode)}
            >
              {CHART_LABEL_MODES.map((value) => (
                <option key={value} value={value}>
                  {t.settings.chartLabelModeOptions[value]}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{t.settings.chartLabelsDescription}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            {t.settings.dangerZone}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-medium">{t.settings.resetTitle}</p>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t.settings.resetDescription}</p>
          </div>
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            <Trash2 className="h-4 w-4" />
            {t.controls.resetData}
          </Button>
        </CardContent>
      </Card>

      {status ? <p className="rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground">{status}</p> : null}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.settings.confirmResetTitle}</DialogTitle>
            <DialogDescription>{t.settings.confirmResetDescription}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="delete-phrase">{t.settings.typeDeletePhrase(DELETE_PHRASE)}</Label>
              <Input
                id="delete-phrase"
                value={phrase}
                onChange={(event) => setPhrase(event.target.value)}
                placeholder={DELETE_PHRASE}
              />
            </div>
            <Button
              variant="destructive"
              className="w-full"
              disabled={busy || phrase !== DELETE_PHRASE}
              onClick={resetAllData}
            >
              <Trash2 className="h-4 w-4" />
              {t.settings.confirmDelete}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
