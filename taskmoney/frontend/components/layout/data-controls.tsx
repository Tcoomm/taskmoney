"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RefreshCcw, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/ui/loading-button";
import { useToast } from "@/components/ui/toast";
import { BASE_CURRENCIES } from "@/lib/currency";
import { type Language, useI18n } from "@/lib/i18n";
import { storage } from "@/lib/storage";
import type { CurrencyCode, ExchangeRates } from "@/lib/types";
import { useAsyncAction } from "@/lib/use-async-action";

const RATE_AUTO_REFRESH_AFTER_MS = 12 * 60 * 60 * 1000;

function shouldAutoRefreshRates(exchangeRates: ExchangeRates | null) {
  if (!exchangeRates) return true;
  if (exchangeRates.source === "fallback") return true;
  const updatedAt = exchangeRates.updated_at ? new Date(exchangeRates.updated_at).getTime() : 0;
  return !updatedAt || Date.now() - updatedAt > RATE_AUTO_REFRESH_AFTER_MS;
}

export function DataControls() {
  const [busy, setBusy] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>("RUB");
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates | null>(null);
  const [status, setStatus] = useState("");
  const { language, setLanguage, t } = useI18n();
  const toast = useToast();
  const rateAction = useAsyncAction<unknown>();

  async function reloadAfter(action: () => Promise<unknown>) {
    setBusy(true);
    setStatus("");
    try {
      await action();
      window.location.reload();
    } catch {
      setStatus(t.controls.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  async function refreshRates() {
    await rateAction.run(async () => {
      const refreshed = await storage.currency.refreshRates();
      setDisplayCurrency(refreshed.displayCurrency);
      setExchangeRates(refreshed.exchangeRates);
      toast.success(t.feedback.ratesUpdated);
      return refreshed;
    }).catch(() => {
      setStatus(t.controls.actionFailed);
      toast.error(t.controls.actionFailed);
    });
  }

  useEffect(() => {
    let cancelled = false;
    storage.currency
      .getSettings()
      .then(async (settings) => {
        if (cancelled) return;
        setDisplayCurrency(settings.displayCurrency);
        setExchangeRates(settings.exchangeRates);
        if (shouldAutoRefreshRates(settings.exchangeRates) && navigator.onLine) {
          try {
            const refreshed = await storage.currency.refreshRates();
            if (cancelled) return;
            setDisplayCurrency(refreshed.displayCurrency);
            setExchangeRates(refreshed.exchangeRates);
          } catch {
            // Keep cached fallback rates quietly when offline or CBR is unavailable.
          }
        }
      })
      .catch(() => setStatus(t.controls.currencyReadError));
    return () => {
      cancelled = true;
    };
  }, [t.controls.currencyReadError]);

  const rateText = exchangeRates?.date
    ? `${exchangeRates.source === "fallback" ? t.controls.fallbackRate : t.controls.cbr} ${exchangeRates.date}`
    : t.controls.fallbackRates;

  return (
    <div className="flex w-full items-center gap-2 overflow-x-auto pb-1 xl:w-auto xl:flex-wrap xl:overflow-visible xl:pb-0">
      <select
        className="h-11 shrink-0 rounded-md border bg-background px-3 text-sm xl:h-9"
        aria-label={t.controls.language}
        value={language}
        disabled={busy || rateAction.loading}
        onChange={(event) => setLanguage(event.target.value as Language)}
      >
        <option value="ru">RU</option>
        <option value="en">EN</option>
      </select>
      <select
        className="h-11 shrink-0 rounded-md border bg-background px-3 text-sm xl:h-9"
        aria-label={t.controls.baseCurrency}
        value={displayCurrency}
        disabled={busy || rateAction.loading}
        onChange={(event) => reloadAfter(() => storage.currency.setDisplayCurrency(event.target.value as CurrencyCode))}
      >
        {BASE_CURRENCIES.map((currency) => (
          <option key={currency} value={currency}>
            {currency}
          </option>
        ))}
      </select>
      <LoadingButton
        className="min-h-11 shrink-0 xl:min-h-0"
        variant="outline"
        size="sm"
        disabled={busy}
        loading={rateAction.loading}
        success={rateAction.success}
        loadingText={t.feedback.updating}
        onClick={refreshRates}
      >
        <RefreshCcw className="h-4 w-4" />
        {t.controls.updateRates}
      </LoadingButton>
      <Button asChild className="min-h-11 shrink-0 xl:min-h-0" variant="outline" size="sm">
        <Link href="/finances/import">
          <Upload className="h-4 w-4" />
          {t.controls.importCenter}
        </Link>
      </Button>
      <span className="shrink-0 text-xs text-muted-foreground">{status || rateText}</span>
    </div>
  );
}
