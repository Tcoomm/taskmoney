"use client";

import Link from "next/link";
import { ChangeEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, FileUp, RefreshCcw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  bankPresets,
  buildPreview,
  inferColumnMapping,
  parseBankFile,
  summarizePreview
} from "@/lib/bank-import/parser";
import type { BankColumnKey, ColumnMapping, ParsedBankRow, RawBankRow } from "@/lib/bank-import/types";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Account, BankPreset, Category, TransactionType } from "@/lib/types";
import { formatMoney } from "@/lib/utils";

const columnKeys: BankColumnKey[] = ["date", "amount", "currency", "description", "operationType", "category"];
const presetIds: BankPreset[] = ["tinkoff", "sber", "alfa", "generic"];

function statusBadge(row: ParsedBankRow, t: ReturnType<typeof useI18n>["t"]) {
  if (row.status === "duplicate") return <Badge variant="outline">{t.finances.duplicates}</Badge>;
  if (row.status === "error") return <Badge variant="danger">{t.finances.importErrors}</Badge>;
  if (row.status === "transfer_detected") return <Badge variant="secondary">{t.finances.possibleTransfers}</Badge>;
  if (row.status === "needs_review") return <Badge variant="warning">{t.finances.requiresReview}</Badge>;
  return <Badge variant={row.kind === "income" ? "success" : row.kind === "transfer" ? "secondary" : "danger"}>{t.finances.willImport}</Badge>;
}

export function BankImportView() {
  const { moneyLocale, t } = useI18n();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Awaited<ReturnType<typeof api.transactions.list>>>([]);
  const [preset, setPreset] = useState<BankPreset>("tinkoff");
  const [accountId, setAccountId] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileHash, setFileHash] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<RawBankRow[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [preview, setPreview] = useState<ParsedBankRow[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [alreadyImported, setAlreadyImported] = useState(false);

  const loadData = useCallback(async () => {
    const [nextAccounts, nextCategories, nextTransactions] = await Promise.all([
      api.accounts.list(),
      api.categories.list("all"),
      api.transactions.list("all")
    ]);
    setAccounts(nextAccounts);
    setCategories(nextCategories);
    setTransactions(nextTransactions);
    setAccountId((current) => current || String(nextAccounts[0]?.id ?? ""));
  }, []);

  useEffect(() => {
    loadData().catch(() => setStatus(t.finances.loadError));
  }, [loadData, t.finances.loadError]);

  useEffect(() => {
    const account = accounts.find((item) => String(item.id) === accountId);
    if (!account || !rawRows.length) {
      setPreview([]);
      return;
    }
    setPreview(buildPreview({ rows: rawRows, mapping, account, categories, existingTransactions: transactions }));
  }, [accountId, accounts, categories, mapping, rawRows, transactions]);

  const selectedAccount = accounts.find((account) => String(account.id) === accountId);
  const summary = useMemo(() => summarizePreview(preview), [preview]);

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatus("");
    try {
      const parsed = await parseBankFile(file);
      const nextMapping = inferColumnMapping(parsed.headers, bankPresets[preset]);
      setFileName(file.name);
      setFileHash(parsed.hash);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(nextMapping);
      setAlreadyImported(await api.bankImports.hasFileHash(parsed.hash));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : t.finances.loadError);
    } finally {
      setBusy(false);
    }
  }

  function updateRow(id: string, patch: Partial<ParsedBankRow>) {
    setPreview((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  async function confirmImport() {
    if (!selectedAccount || !fileName || !fileHash) return;
    setBusy(true);
    setStatus("");
    try {
      const result = await api.bankImports.commit({
        bankName: bankPresets[preset].label,
        accountId: selectedAccount.id,
        fileName,
        fileHash,
        rows: preview,
        categories,
        existingTransactions: transactions
      });
      setStatus(
        `${t.finances.importSummary}: ${t.finances.imported} ${result.imported}, ${t.finances.skippedDuplicates} ${result.skippedDuplicates}, ${t.finances.possibleTransfers} ${result.detectedTransfers}, ${t.finances.importErrors} ${result.errors}`
      );
      setRawRows([]);
      setPreview([]);
      setFileName("");
      await loadData();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : t.finances.loadError);
    } finally {
      setBusy(false);
    }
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
          <h1 className="text-2xl font-semibold tracking-normal">{t.finances.bankImport}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.finances.privacyNote}</p>
        </div>
        <Button disabled={!preview.length || busy} onClick={confirmImport}>
          <Check className="h-4 w-4" />
          {t.finances.confirmImport}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.finances.statement}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-[180px_1fr_1fr] lg:items-end">
          <div className="space-y-2">
            <Label>{t.finances.chooseBank}</Label>
            <select
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              value={preset}
              onChange={(event) => {
                const next = event.target.value as BankPreset;
                setPreset(next);
                if (headers.length) setMapping(inferColumnMapping(headers, bankPresets[next]));
              }}
            >
              {presetIds.map((id) => (
                <option key={id} value={id}>
                  {bankPresets[id].label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>{t.finances.chooseAccount}</Label>
            <select
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currency}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>{t.finances.uploadStatement}</Label>
            <Input type="file" accept=".csv,.xlsx,.xls" disabled={busy} onChange={loadFile} />
          </div>
        </CardContent>
      </Card>

      {alreadyImported ? (
        <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
          {t.finances.fileAlreadyImported}
        </p>
      ) : null}
      {status ? <p className="rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground">{status}</p> : null}

      {headers.length ? (
        <Card>
          <CardHeader>
            <CardTitle>{t.finances.mapping}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {columnKeys.map((key) => (
              <div key={key} className="space-y-2">
                <Label>{key}</Label>
                <select
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={mapping[key] ?? ""}
                  onChange={(event) => setMapping({ ...mapping, [key]: event.target.value || undefined })}
                >
                  <option value="">—</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <section className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">{t.finances.newOperations}</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-semibold">{summary.willImport}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">{t.finances.duplicates}</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-semibold">{summary.duplicates}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">{t.finances.possibleTransfers}</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-semibold">{summary.transfers}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-muted-foreground">{t.finances.importErrors}</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-semibold">{summary.errors}</p></CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>{t.finances.importPreview}</CardTitle>
        </CardHeader>
        <CardContent>
          {!preview.length ? (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              <FileUp className="mx-auto mb-3 h-5 w-5" />
              {t.finances.noFile}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.finances.date}</TableHead>
                  <TableHead>{t.finances.description}</TableHead>
                  <TableHead>{t.finances.type}</TableHead>
                  <TableHead>{t.finances.category}</TableHead>
                  <TableHead>{t.finances.targetAccount}</TableHead>
                  <TableHead>{t.finances.tableAmount}</TableHead>
                  <TableHead>{t.finances.status}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.date ?? row.rawDate}</TableCell>
                    <TableCell>
                      <p className="font-medium">{row.description}</p>
                      {row.error ? <p className="mt-1 text-xs text-destructive">{row.error}</p> : null}
                    </TableCell>
                    <TableCell>
                      <select
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                        value={row.kind}
                        onChange={(event) =>
                          updateRow(row.id, {
                            kind: event.target.value as TransactionType,
                            categoryId: event.target.value === "transfer" ? null : row.categoryId,
                            status: row.status === "duplicate" || row.status === "error" ? row.status : "will_import"
                          })
                        }
                      >
                        <option value="income">{t.labels.transactionType.income}</option>
                        <option value="expense">{t.labels.transactionType.expense}</option>
                        <option value="transfer">{t.labels.transactionType.transfer}</option>
                      </select>
                    </TableCell>
                    <TableCell>
                      {row.kind === "transfer" ? (
                        <span className="text-sm text-muted-foreground">{t.finances.internalTransfer}</span>
                      ) : (
                        <select
                          className="h-9 rounded-md border bg-background px-2 text-sm"
                          value={row.categoryId ?? ""}
                          onChange={(event) =>
                            updateRow(row.id, { categoryId: event.target.value ? Number(event.target.value) : null })
                          }
                        >
                          <option value="">{t.finances.uncategorized}</option>
                          {categories
                            .filter((category) => category.type === row.kind)
                            .map((category) => (
                              <option key={category.id} value={category.id}>
                                {category.name}
                              </option>
                            ))}
                        </select>
                      )}
                    </TableCell>
                    <TableCell>
                      {row.kind === "transfer" ? (
                        <select
                          className="h-9 rounded-md border bg-background px-2 text-sm"
                          value={row.targetAccountId ?? ""}
                          onChange={(event) =>
                            updateRow(row.id, { targetAccountId: event.target.value ? Number(event.target.value) : null })
                          }
                        >
                          <option value="">{t.finances.chooseAccount}</option>
                          {accounts
                            .filter((account) => account.id !== selectedAccount?.id)
                            .map((account) => (
                              <option key={account.id} value={account.id}>
                                {account.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatMoney(Math.abs(row.amount), row.currency, moneyLocale)}
                    </TableCell>
                    <TableCell>{statusBadge(row, t)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {busy ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <RefreshCcw className="h-4 w-4 animate-spin" />
          {t.finances.loading}
        </div>
      ) : null}
    </div>
  );
}
