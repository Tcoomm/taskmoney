"use client";

import Link from "next/link";
import { ChangeEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Download, FileUp, RefreshCcw, Upload } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingButton } from "@/components/ui/loading-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { buildPreview, parseBankFile, summarizePreview } from "@/lib/bank-import/parser";
import type { ExcelBlockDiagnostic, ParsedBankRow, RawBankRow } from "@/lib/bank-import/types";
import { api } from "@/lib/api";
import { BASE_CURRENCIES } from "@/lib/currency";
import { exportTransactionsToExcel, type ExcelExportMethod } from "@/lib/excel-export";
import { useI18n } from "@/lib/i18n";
import { storage } from "@/lib/storage";
import type { Account, Category, CurrencyCode, ExchangeRates } from "@/lib/types";
import { useAsyncAction } from "@/lib/use-async-action";
import { formatMoney } from "@/lib/utils";

const DEFAULT_IMPORT_ACCOUNT_NAME = "Основной счёт";

function statusBadge(row: ParsedBankRow, t: ReturnType<typeof useI18n>["t"]) {
  if (row.status === "duplicate") return <Badge variant="outline">{t.finances.duplicates}</Badge>;
  if (row.status === "error") return <Badge variant="warning">{t.finances.invalidRow}</Badge>;
  if (row.status === "needs_review") return <Badge variant="warning">{t.finances.requiresReview}</Badge>;
  return <Badge variant="secondary">{t.finances.willImport}</Badge>;
}

function kindBadge(row: ParsedBankRow, t: ReturnType<typeof useI18n>["t"]) {
  const variant = row.kind === "income" ? "success" : row.kind === "expense" ? "danger" : "transfer";
  return <Badge variant={variant}>{t.labels.transactionType[row.kind]}</Badge>;
}

function diagnosticFormatLabel(format: ExcelBlockDiagnostic["format"], t: ReturnType<typeof useI18n>["t"]) {
  if (format === "4_no_currency") return t.importPage.format4NoCurrency;
  if (format === "5_with_currency") return t.importPage.format5WithCurrency;
  return t.importPage.transferBlockFound;
}

export function BankImportView() {
  const { moneyLocale, t } = useI18n();
  const toast = useToast();
  const [importType, setImportType] = useState<"backup" | "excel">("excel");
  const [account, setAccount] = useState<Account | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Awaited<ReturnType<typeof api.transactions.list>>>([]);
  const [fileName, setFileName] = useState("");
  const [fileHash, setFileHash] = useState("");
  const [rawRows, setRawRows] = useState<RawBankRow[]>([]);
  const [preview, setPreview] = useState<ParsedBankRow[]>([]);
  const [diagnostics, setDiagnostics] = useState<ExcelBlockDiagnostic[]>([]);
  const [defaultImportCurrency, setDefaultImportCurrency] = useState<CurrencyCode>("RUB");
  const [baseCurrency, setBaseCurrency] = useState<CurrencyCode>("RUB");
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [treatUsdtAsUsd, setTreatUsdtAsUsd] = useState(true);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [alreadyImported, setAlreadyImported] = useState(false);
  const exportJsonAction = useAsyncAction<void>();
  const importJsonAction = useAsyncAction<void>();
  const exportExcelAction = useAsyncAction<ExcelExportMethod>();
  const importExcelAction = useAsyncAction<unknown>();
  const actionBusy =
    busy ||
    exportJsonAction.loading ||
    importJsonAction.loading ||
    exportExcelAction.loading ||
    importExcelAction.loading;

  const loadData = useCallback(async () => {
    const [nextAccounts, nextCategories, nextTransactions, currencySettings] = await Promise.all([
      api.accounts.list(),
      api.categories.list("all"),
      api.transactions.list("all"),
      api.currency.settings()
    ]);
    let importAccount = nextAccounts.find((item) => item.name === DEFAULT_IMPORT_ACCOUNT_NAME) ?? null;
    if (!importAccount) {
      importAccount = await api.accounts.create({
        name: DEFAULT_IMPORT_ACCOUNT_NAME,
        type: "manual",
        institution: "TaskMoney",
        currency: currencySettings.displayCurrency,
        balance: 0
      });
    }
    setAccount(importAccount);
    setCategories(nextCategories);
    setTransactions(nextTransactions);
    setBaseCurrency(currencySettings.displayCurrency);
    setDefaultImportCurrency((current) => current || currencySettings.displayCurrency);
    setExchangeRates(currencySettings.exchangeRates);
  }, []);

  useEffect(() => {
    loadData().catch(() => setStatus(t.finances.loadError));
  }, [loadData, t.finances.loadError]);

  useEffect(() => {
    if (!account || !rawRows.length || !exchangeRates) {
      setPreview([]);
      return;
    }
    setPreview(
      buildPreview({
        rows: rawRows,
        account,
        categories,
        existingTransactions: transactions,
        defaultCurrency: defaultImportCurrency,
        baseCurrency,
        exchangeRates,
        treatUsdtAsUsd
      })
    );
  }, [account, baseCurrency, categories, defaultImportCurrency, exchangeRates, rawRows, transactions, treatUsdtAsUsd]);

  const summary = useMemo(() => summarizePreview(preview), [preview]);

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatus("");
    try {
      const parsed = await parseBankFile(file);
      setFileName(file.name);
      setFileHash(parsed.hash);
      setRawRows(parsed.rows);
      setDiagnostics(parsed.diagnostics);
      setAlreadyImported(await api.bankImports.hasFileHash(parsed.hash));
      if (!parsed.rows.length) setStatus(t.importPage.noExcelRows);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : t.finances.loadError);
      setRawRows([]);
      setPreview([]);
      setDiagnostics([]);
      setFileName("");
      setFileHash("");
    } finally {
      setBusy(false);
    }
  }

  async function changeBaseCurrency(nextCurrency: CurrencyCode) {
    setBaseCurrency(nextCurrency);
    await api.currency.setDisplayCurrency(nextCurrency);
  }

  async function confirmImport() {
    if (!account || !fileName || !fileHash || !preview.length) return;
    if (preview.some((row) => row.status === "needs_review")) {
      setStatus(t.finances.missingRate);
      return;
    }
    await importExcelAction.run(async () => {
      setStatus("");
      const result = await api.bankImports.commit({
        bankName: "Excel",
        accountId: account.id,
        fileName,
        fileHash,
        rows: preview,
        categories,
        existingTransactions: transactions
      });
      setStatus(
        `${t.finances.importSummary}: ${t.finances.imported} ${result.imported}, ${t.finances.skippedDuplicates} ${result.skippedDuplicates}, ${t.finances.importErrors} ${result.errors}`
      );
      setRawRows([]);
      setPreview([]);
      setDiagnostics([]);
      setFileName("");
      setFileHash("");
      await loadData();
      toast.success(t.feedback.importCompleted);
      return result;
    }).catch((error) => {
      setStatus(error instanceof Error ? error.message : t.finances.loadError);
      toast.error(t.feedback.importFailed);
    });
  }

  async function exportBackup() {
    if (!window.confirm(t.controls.sensitiveExportWarning)) return;
    await exportJsonAction.run(async () => {
      const json = await storage.exportJson();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `taskmoney-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(t.feedback.jsonExported);
    }).catch(() => toast.error(t.feedback.exportFailed));
  }

  async function exportExcel() {
    await exportExcelAction.run(async () => {
      const method = await exportTransactionsToExcel(transactions, categories, {
        income: t.finances.income,
        expenses: t.finances.expenses,
        movements: t.finances.movements,
        date: t.finances.date,
        category: t.finances.category,
        amount: t.finances.amount,
        currency: t.finances.currency,
        description: t.finances.description,
        uncategorized: t.finances.uncategorized
      });
      toast.success(t.feedback.excelExported, method === "download" ? undefined : t.feedback.mobileFileReady);
      return method;
    }).catch(() => {
      setStatus(t.controls.actionFailed);
      toast.error(t.feedback.excelExportFailed);
    });
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    await importJsonAction.run(async () => {
      setStatus("");
      await storage.importJson(await file.text());
      setStatus(t.importPage.backupImported);
      toast.success(t.feedback.importCompleted);
      window.setTimeout(() => window.location.reload(), 700);
    }).catch((error) => {
      setStatus(error instanceof Error ? error.message : t.controls.actionFailed);
      toast.error(t.feedback.importFailed);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <Button asChild variant="ghost" className="-ml-3 mb-2">
            <Link href="/finances">
              <ArrowLeft className="h-4 w-4" />
              {t.nav.finances}
            </Link>
          </Button>
          <h1 className="text-2xl font-semibold tracking-normal">{t.importPage.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.importPage.subtitle}</p>
        </div>
        {importType === "excel" ? (
          <LoadingButton
            className="fixed inset-x-3 bottom-3 z-30 shadow-xl md:static md:inset-auto md:shadow-none"
            disabled={!preview.length || actionBusy || preview.every((row) => row.status === "error" || row.status === "duplicate")}
            loading={importExcelAction.loading}
            success={importExcelAction.success}
            loadingText={t.feedback.importing}
            onClick={confirmImport}
          >
            <Check className="h-4 w-4" />
            {t.finances.confirmImport}
          </LoadingButton>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.importPage.importType}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant={importType === "backup" ? "default" : "outline"} onClick={() => setImportType("backup")}>
            {t.importPage.backupJson}
          </Button>
          <Button variant={importType === "excel" ? "default" : "outline"} onClick={() => setImportType("excel")}>
            {t.importPage.excelTransactions}
          </Button>
        </CardContent>
      </Card>

      {importType === "backup" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t.importPage.backupJson}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{t.importPage.backupDescription}</p>
            <div className="flex flex-wrap gap-2">
              <LoadingButton
                variant="outline"
                disabled={actionBusy}
                loading={exportJsonAction.loading}
                success={exportJsonAction.success}
                loadingText={t.feedback.exporting}
                onClick={exportBackup}
              >
                <Download className="h-4 w-4" />
                {t.controls.exportJson}
              </LoadingButton>
              <Label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border bg-background px-4 py-2 text-sm font-medium hover:bg-muted">
                <Upload className="h-4 w-4" />
                {importJsonAction.loading ? t.feedback.importing : t.controls.importJson}
                <Input type="file" accept="application/json,.json" className="hidden" disabled={actionBusy} onChange={importBackup} />
              </Label>
            </div>
            {status ? <p className="rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground">{status}</p> : null}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t.importPage.excelTransactions}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <p className="max-w-3xl text-sm leading-6 text-muted-foreground md:block">{t.importPage.excelDescription}</p>
              <div className="flex flex-wrap gap-2 rounded-md border bg-background/60 p-3">
                <LoadingButton
                  variant="outline"
                  disabled={actionBusy || !transactions.length}
                  loading={exportExcelAction.loading}
                  success={exportExcelAction.success}
                  loadingText={t.feedback.exporting}
                  onClick={exportExcel}
                >
                  <Download className="h-4 w-4" />
                  {t.finances.exportExcel}
                </LoadingButton>
                <p className="text-sm text-muted-foreground">
                  {t.finances.shownOperations(transactions.length)}
                </p>
              </div>
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-start">
                <div className="space-y-2">
                  <Label>{t.importPage.uploadExcel}</Label>
                  <Input type="file" accept=".xlsx,.xls,.csv,text/csv" disabled={actionBusy} onChange={loadFile} />
                  <p className="text-xs text-muted-foreground">{t.importPage.excelOnly}</p>
                </div>
                <div className="space-y-2">
                  <Label>{t.finances.defaultImportCurrency}</Label>
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={defaultImportCurrency}
                    onChange={(event) => setDefaultImportCurrency(event.target.value as CurrencyCode)}
                  >
                    {BASE_CURRENCIES.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setAdvancedOpen((current) => !current)}>
                {advancedOpen ? t.importPage.hideAdvanced : t.importPage.showAdvanced}
              </Button>
              {advancedOpen ? (
                <div className="grid gap-4 rounded-md border bg-background/60 p-4 md:grid-cols-[220px_220px_minmax(0,1fr)] md:items-end">
                  <div className="space-y-2">
                    <Label>{t.finances.baseCurrency}</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={baseCurrency}
                      onChange={(event) => changeBaseCurrency(event.target.value as CurrencyCode)}
                    >
                      {BASE_CURRENCIES.map((currency) => (
                        <option key={currency} value={currency}>
                          {currency}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Label className="flex h-10 items-center gap-2 rounded-md border bg-card px-3 text-sm">
                    <input
                      type="checkbox"
                      checked={treatUsdtAsUsd}
                      onChange={(event) => setTreatUsdtAsUsd(event.target.checked)}
                    />
                    {t.finances.treatUsdtAsUsd}
                  </Label>
                  <p className="text-sm text-muted-foreground">{t.finances.originalCurrencyNote}</p>
                </div>
              ) : null}
              {fileName ? (
                <Badge variant="secondary">
                  {fileName}
                </Badge>
              ) : null}
            </CardContent>
          </Card>

          {alreadyImported ? (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
              {t.finances.fileAlreadyImported}
            </p>
          ) : null}
          {status ? <p className="rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground">{status}</p> : null}

          {diagnostics.length ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">{t.importPage.parserDiagnostics}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {diagnostics.map((item) => (
                  <div
                    key={`${item.sheetName}-${item.kind}-${item.headerRow}-${item.startCol}`}
                    className="rounded-md border bg-background/60 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={item.kind === "income" ? "success" : item.kind === "expense" ? "danger" : "transfer"}>
                        {item.kind === "income"
                          ? t.importPage.foundIncomeBlock
                          : item.kind === "expense"
                            ? t.importPage.foundExpenseBlock
                            : t.importPage.foundTransferBlock}
                      </Badge>
                      <Badge variant="outline">{diagnosticFormatLabel(item.format, t)}</Badge>
                    </div>
                    <p className="mt-2 text-muted-foreground">
                      {item.sheetName} · row {item.headerRow}, col {item.startCol}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {t.importPage.rowsParsed}: {item.rowsParsed} · {t.importPage.rowsSkipped}: {item.rowsSkipped} ·{" "}
                      {t.importPage.blockErrors}: {item.errors}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <section className="grid grid-cols-2 gap-3 md:grid-cols-5 md:gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm text-muted-foreground">{t.importPage.foundIncome}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{summary.incomeRows}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm text-muted-foreground">{t.importPage.foundExpenses}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{summary.expenseRows}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm text-muted-foreground">{t.importPage.foundTransfers}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{summary.transferRows}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm text-muted-foreground">{t.finances.importErrors}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{summary.errors}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm text-muted-foreground">{t.importPage.categoriesToCreate}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{summary.categoriesToCreate}</p>
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>{t.importPage.preview}</CardTitle>
            </CardHeader>
            <CardContent>
              {!preview.length ? (
                <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                  <FileUp className="mx-auto mb-3 h-5 w-5" />
                  {t.importPage.noExcelFile}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.finances.type}</TableHead>
                      <TableHead>{t.finances.date}</TableHead>
                      <TableHead>{t.finances.category}</TableHead>
                      <TableHead>{t.finances.amount}</TableHead>
                      <TableHead>{t.finances.currency}</TableHead>
                      <TableHead>{t.finances.description}</TableHead>
                      <TableHead>{t.finances.status}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          {kindBadge(row, t)}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">{row.date ?? "—"}</p>
                          {row.status === "error" && row.dateDiagnostic ? (
                            <p className="mt-1 text-xs text-muted-foreground">{row.dateDiagnostic}</p>
                          ) : null}
                        </TableCell>
                        <TableCell>{row.kind === "transfer" ? t.labels.transactionType.transfer : row.categoryName || t.finances.uncategorized}</TableCell>
                        <TableCell
                          className={
                            row.kind === "income"
                              ? "text-right text-emerald-600"
                              : row.kind === "expense"
                                ? "text-right text-rose-600"
                                : "text-right text-[#EFBF04]"
                          }
                        >
                          {row.originalAmount ? formatMoney(row.originalAmount, row.originalCurrency, moneyLocale) : row.rawAmount || "—"}
                        </TableCell>
                        <TableCell>{row.originalCurrency}</TableCell>
                        <TableCell className="max-w-md">
                          <p className="truncate">{row.description || "—"}</p>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            {statusBadge(row, t)}
                            {row.error ? <p className="text-xs text-destructive">{row.error}</p> : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          {actionBusy ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <RefreshCcw className="h-4 w-4 animate-spin" />
              {t.finances.loading}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
