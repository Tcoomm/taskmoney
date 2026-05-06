"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { Download, RefreshCcw, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { type Language, useI18n } from "@/lib/i18n";
import { storage } from "@/lib/storage";
import type { CurrencyCode, ExchangeRates } from "@/lib/types";

export function DataControls() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>("RUB");
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates | null>(null);
  const [status, setStatus] = useState("");
  const { language, setLanguage, t } = useI18n();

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

  useEffect(() => {
    storage.currency
      .getSettings()
      .then((settings) => {
        setDisplayCurrency(settings.displayCurrency);
        setExchangeRates(settings.exchangeRates);
      })
      .catch(() => setStatus(t.controls.currencyReadError));
  }, [t.controls.currencyReadError]);

  async function exportJson() {
    if (!window.confirm(t.controls.sensitiveExportWarning)) return;
    const json = await storage.exportJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `taskmoney-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importJson(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    await reloadAfter(async () => storage.importJson(await file.text()));
  }

  const rateText = exchangeRates?.date
    ? `${exchangeRates.source === "fallback" ? t.controls.fallbackRate : t.controls.cbr} ${exchangeRates.date}`
    : t.controls.fallbackRates;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="h-9 rounded-md border bg-background px-3 text-sm"
        aria-label={t.controls.language}
        value={language}
        disabled={busy}
        onChange={(event) => setLanguage(event.target.value as Language)}
      >
        <option value="ru">RU</option>
        <option value="en">EN</option>
      </select>
      <select
        className="h-9 rounded-md border bg-background px-3 text-sm"
        aria-label={t.controls.displayCurrency}
        value={displayCurrency}
        disabled={busy}
        onChange={(event) => reloadAfter(() => storage.currency.setDisplayCurrency(event.target.value as CurrencyCode))}
      >
        {SUPPORTED_CURRENCIES.map((currency) => (
          <option key={currency.code} value={currency.code}>
            {currency.code}
          </option>
        ))}
      </select>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => reloadAfter(storage.currency.refreshRates)}>
        <RefreshCcw className="h-4 w-4" />
        {t.controls.updateRates}
      </Button>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => reloadAfter(storage.resetLocalData)}>
        <RefreshCcw className="h-4 w-4" />
        {t.controls.resetData}
      </Button>
      <Button variant="outline" size="sm" disabled={busy} onClick={exportJson}>
        <Download className="h-4 w-4" />
        {t.controls.exportJson}
      </Button>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
        <Upload className="h-4 w-4" />
        {t.controls.importJson}
      </Button>
      <input ref={inputRef} type="file" accept="application/json,.json" className="hidden" onChange={importJson} />
      <span className="text-xs text-muted-foreground">{status || rateText}</span>
    </div>
  );
}
