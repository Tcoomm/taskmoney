"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Archive, Pencil, Plus, Trash2, Upload } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { useI18n } from "@/lib/i18n";
import type { Account, Category, CurrencyCode, Transaction, TransactionType } from "@/lib/types";
import { formatMoney, toNumber } from "@/lib/utils";

const transactionTypes: (TransactionType | "all")[] = ["all", "income", "expense", "transfer"];

export function FinancesView() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [typeFilter, setTypeFilter] = useState<TransactionType | "all">("all");
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>("RUB");
  const { dateLocale, moneyLocale, t } = useI18n();
  const [transactionForm, setTransactionForm] = useState({
    type: "expense" as TransactionType,
    amount: "",
    currency: "RUB" as CurrencyCode,
    account_id: "",
    target_account_id: "",
    category_id: "",
    title: "",
    description: "",
    date: new Date().toISOString().slice(0, 10)
  });
  const [categoryForm, setCategoryForm] = useState({
    name: "",
    type: "expense" as Category["type"],
    color: "#737373",
    icon: "wallet"
  });
  const [accountForm, setAccountForm] = useState({
    name: "",
    type: "bank" as Account["type"],
    institution: "",
    currency: "RUB" as CurrencyCode
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [nextTransactions, nextCategories, nextAccounts, currencySettings] = await Promise.all([
        api.transactions.list(typeFilter),
        api.categories.list("all"),
        api.accounts.list(),
        api.currency.settings()
      ]);
      setTransactions(nextTransactions);
      setCategories(nextCategories);
      setAccounts(nextAccounts);
      setDisplayCurrency(currencySettings.displayCurrency);
      setTransactionForm((current) => ({ ...current, currency: currencySettings.displayCurrency }));
      setError("");
    } catch (err) {
      setError(t.finances.loadError);
    } finally {
      setLoading(false);
    }
  }, [t.finances.loadError, typeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = useMemo(() => {
    return transactions.reduce(
      (acc, transaction) => {
        const amount = toNumber(transaction.converted_amount ?? transaction.amount);
        if (transaction.type === "income") acc.income += amount;
        if (transaction.type === "expense") acc.expense += amount;
        if (transaction.type === "transfer") acc.transfers += amount;
        return acc;
      },
      { income: 0, expense: 0, transfers: 0 }
    );
  }, [transactions]);

  const expenseChart = useMemo(() => {
    const grouped = new Map<string, number>();
    transactions
      .filter((transaction) => transaction.type === "expense")
      .forEach((transaction) => {
        const label = format(new Date(transaction.date), t.common.dateShort, { locale: dateLocale });
        grouped.set(label, (grouped.get(label) ?? 0) + toNumber(transaction.converted_amount ?? transaction.amount));
      });
    return Array.from(grouped.entries()).map(([date, amount]) => ({ date, amount }));
  }, [dateLocale, t.common.dateShort, transactions]);

  const availableCategories = categories.filter((category) => category.type === transactionForm.type);
  const activeAccounts = accounts.filter((account) => account.is_active);

  async function createTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.transactions.create({
        type: transactionForm.type,
        amount: Number(transactionForm.amount),
        currency: transactionForm.currency,
        account_id: transactionForm.account_id ? Number(transactionForm.account_id) : activeAccounts[0]?.id ?? null,
        target_account_id:
          transactionForm.type === "transfer" && transactionForm.target_account_id
            ? Number(transactionForm.target_account_id)
            : null,
        category_id: transactionForm.category_id ? Number(transactionForm.category_id) : null,
        title: transactionForm.title,
        description: transactionForm.description || null,
        date: transactionForm.date
      });
      setOpen(false);
      setTransactionForm({
        type: "expense",
        amount: "",
        currency: displayCurrency,
        account_id: "",
        target_account_id: "",
        category_id: "",
        title: "",
        description: "",
        date: new Date().toISOString().slice(0, 10)
      });
      await loadData();
    } catch (err) {
      setError(t.finances.createTransactionError);
    }
  }

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.categories.create(categoryForm);
      setCategoryForm({ name: "", type: "expense", color: "#737373", icon: "wallet" });
      await loadData();
    } catch (err) {
      setError(t.finances.createCategoryError);
    }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      if (editingAccountId) {
        await api.accounts.update(editingAccountId, {
          name: accountForm.name,
          type: accountForm.type,
          institution: accountForm.institution || null,
          currency: accountForm.currency
        });
      } else {
        await api.accounts.create({
          name: accountForm.name,
          type: accountForm.type,
          institution: accountForm.institution || null,
          currency: accountForm.currency
        });
      }
      setAccountOpen(false);
      setEditingAccountId(null);
      setAccountForm({ name: "", type: "bank", institution: "", currency: displayCurrency });
      await loadData();
    } catch {
      setError(t.finances.loadError);
    }
  }

  async function archiveAccount(id: number) {
    await api.accounts.archive(id);
    await loadData();
  }

  function editAccount(account: Account) {
    setEditingAccountId(account.id);
    setAccountForm({
      name: account.name,
      type: account.type,
      institution: account.institution ?? "",
      currency: account.currency
    });
    setAccountOpen(true);
  }

  async function deleteTransaction(id: number) {
    await api.transactions.delete(id);
    setTransactions((current) => current.filter((transaction) => transaction.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">{t.finances.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t.finances.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/finances/import">
              <Upload className="h-4 w-4" />
              {t.finances.bankImport}
            </Link>
          </Button>
          <Dialog open={accountOpen} onOpenChange={setAccountOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                onClick={() => {
                  setEditingAccountId(null);
                  setAccountForm({ name: "", type: "bank", institution: "", currency: displayCurrency });
                }}
              >
                <Plus className="h-4 w-4" />
                {t.finances.addAccount}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingAccountId ? t.finances.editAccount : t.finances.addAccount}</DialogTitle>
                <DialogDescription>{t.finances.accountsSubtitle}</DialogDescription>
              </DialogHeader>
              <form className="space-y-4" onSubmit={createAccount}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="account-name">{t.finances.accountName}</Label>
                    <Input
                      id="account-name"
                      value={accountForm.name}
                      onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t.finances.accountType}</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={accountForm.type}
                      onChange={(event) => setAccountForm({ ...accountForm, type: event.target.value as Account["type"] })}
                    >
                      {(["bank", "cash", "exchange", "wallet", "manual"] as Account["type"][]).map((type) => (
                        <option key={type} value={type}>
                          {t.labels.accountType[type]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="institution">{t.finances.institution}</Label>
                    <Input
                      id="institution"
                      value={accountForm.institution}
                      onChange={(event) => setAccountForm({ ...accountForm, institution: event.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t.finances.currency}</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={accountForm.currency}
                      onChange={(event) => setAccountForm({ ...accountForm, currency: event.target.value as CurrencyCode })}
                    >
                      {SUPPORTED_CURRENCIES.map((currency) => (
                        <option key={currency.code} value={currency.code}>
                          {currency.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" />
                  {editingAccountId ? t.finances.saveAccount : t.finances.addAccount}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" />
              {t.finances.addTransaction}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.finances.addTransactionTitle}</DialogTitle>
              <DialogDescription>{t.finances.addTransactionDescription}</DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={createTransaction}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t.finances.type}</Label>
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={transactionForm.type}
                    onChange={(event) =>
                      setTransactionForm({ ...transactionForm, type: event.target.value as TransactionType, category_id: "" })
                    }
                  >
                    <option value="income">{t.labels.transactionType.income}</option>
                    <option value="expense">{t.labels.transactionType.expense}</option>
                    <option value="transfer">{t.labels.transactionType.transfer}</option>
                  </select>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_112px]">
                  <div className="space-y-2">
                    <Label htmlFor="amount">{t.finances.amount}</Label>
                    <Input
                      id="amount"
                      type="number"
                      step="0.01"
                      min="0"
                      value={transactionForm.amount}
                      onChange={(event) => setTransactionForm({ ...transactionForm, amount: event.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t.finances.currency}</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={transactionForm.currency}
                      onChange={(event) => setTransactionForm({ ...transactionForm, currency: event.target.value as CurrencyCode })}
                    >
                      {SUPPORTED_CURRENCIES.map((currency) => (
                        <option key={currency.code} value={currency.code}>
                          {currency.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{transactionForm.type === "transfer" ? t.finances.sourceAccount : t.finances.tableAccount}</Label>
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={transactionForm.account_id}
                    onChange={(event) => setTransactionForm({ ...transactionForm, account_id: event.target.value })}
                  >
                    <option value="">{t.finances.chooseAccount}</option>
                    {activeAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} · {account.currency}
                      </option>
                    ))}
                  </select>
                </div>
                {transactionForm.type === "transfer" ? (
                  <div className="space-y-2">
                    <Label>{t.finances.targetAccount}</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={transactionForm.target_account_id}
                      onChange={(event) => setTransactionForm({ ...transactionForm, target_account_id: event.target.value })}
                    >
                      <option value="">{t.finances.chooseAccount}</option>
                      {activeAccounts
                        .filter((account) => String(account.id) !== transactionForm.account_id)
                        .map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name} · {account.currency}
                          </option>
                        ))}
                    </select>
                  </div>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="title">{t.finances.transactionTitle}</Label>
                <Input
                  id="title"
                  value={transactionForm.title}
                  onChange={(event) => setTransactionForm({ ...transactionForm, title: event.target.value })}
                  required
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {transactionForm.type !== "transfer" ? (
                <div className="space-y-2">
                  <Label>{t.finances.category}</Label>
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={transactionForm.category_id}
                    onChange={(event) => setTransactionForm({ ...transactionForm, category_id: event.target.value })}
                  >
                    <option value="">{t.finances.uncategorized}</option>
                    {availableCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>
                ) : null}
                <div className="space-y-2">
                  <Label htmlFor="date">{t.finances.date}</Label>
                  <Input
                    id="date"
                    type="date"
                    value={transactionForm.date}
                    onChange={(event) => setTransactionForm({ ...transactionForm, date: event.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">{t.finances.description}</Label>
                <Textarea
                  id="description"
                  value={transactionForm.description}
                  onChange={(event) => setTransactionForm({ ...transactionForm, description: event.target.value })}
                />
              </div>
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" />
                {t.finances.saveTransaction}
              </Button>
            </form>
          </DialogContent>
          </Dialog>
        </div>
      </div>

      <section className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.finances.income}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-emerald-600">{formatMoney(totals.income, displayCurrency, moneyLocale)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.finances.expenses}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-rose-600">{formatMoney(totals.expense, displayCurrency, moneyLocale)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.finances.net}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
              {formatMoney(totals.income - totals.expense, displayCurrency, moneyLocale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">{t.finances.movements}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
              {formatMoney(totals.transfers, displayCurrency, moneyLocale)}
            </p>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>{t.finances.accounts}</CardTitle>
        </CardHeader>
        <CardContent>
          {accounts.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {accounts.map((account) => (
                <div key={account.id} className="rounded-lg border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{account.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t.labels.accountType[account.type]} · {account.institution || account.currency}
                      </p>
                    </div>
                    <Badge variant={account.is_active ? "secondary" : "outline"}>
                      {account.is_active ? t.finances.active : t.finances.archived}
                    </Badge>
                  </div>
                  <div className="mt-4 flex items-end justify-between gap-3">
                    <p className="text-xl font-semibold">{formatMoney(account.balance, account.currency, moneyLocale)}</p>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" title={t.finances.editAccount} onClick={() => editAccount(account)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {account.is_active ? (
                        <Button variant="ghost" size="icon" title={t.finances.archiveAccount} onClick={() => archiveAccount(account.id)}>
                          <Archive className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {t.finances.accountsSubtitle}
            </p>
          )}
        </CardContent>
      </Card>

      <section className="grid gap-4 xl:grid-cols-[1fr_0.8fr]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t.finances.expenseChart}</CardTitle>
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as TransactionType | "all")}
            >
              {transactionTypes.map((item) => (
                <option key={item} value={item}>
                  {t.labels.transactionType[item]}
                </option>
              ))}
            </select>
          </CardHeader>
          <CardContent className="h-72">
            {expenseChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={expenseChart}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} />
                  <Tooltip formatter={(value) => formatMoney(Number(value), displayCurrency, moneyLocale)} />
                  <Bar dataKey="amount" fill="#737373" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                {t.finances.noExpensesChart}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.finances.categories}</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-3 md:grid-cols-[minmax(0,1fr)_144px_44px] md:items-center" onSubmit={createCategory}>
              <Input
                aria-label={t.finances.categoryName}
                placeholder={t.finances.categoryPlaceholder}
                value={categoryForm.name}
                onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })}
                required
              />
              <select
                className="h-10 rounded-md border bg-background px-3 text-sm"
                aria-label={t.finances.type}
                value={categoryForm.type}
                onChange={(event) =>
                  setCategoryForm({
                    ...categoryForm,
                    type: event.target.value as Category["type"],
                    color: event.target.value === "income" ? "#22c55e" : "#737373"
                  })
                }
              >
                <option value="income">{t.labels.transactionType.income}</option>
                <option value="expense">{t.labels.transactionType.expense}</option>
              </select>
              <Button type="submit" size="icon" title={t.finances.createCategory} className="w-full md:w-11">
                <Plus className="h-4 w-4" />
              </Button>
            </form>
            <div className="mt-5 flex flex-wrap gap-2">
              {categories.map((category) => (
                <Badge key={category.id} variant={category.type === "income" ? "success" : "secondary"}>
                  <span className="mr-1.5 h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />
                  {category.name}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>{t.finances.transactions}</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
          {loading ? (
            <p className="text-sm text-muted-foreground">{t.finances.loading}</p>
          ) : transactions.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.finances.tableTitle}</TableHead>
                  <TableHead>{t.finances.tableType}</TableHead>
                  <TableHead>{t.finances.tableAccount}</TableHead>
                  <TableHead>{t.finances.tableCategory}</TableHead>
                  <TableHead>{t.finances.tableDate}</TableHead>
                  <TableHead className="text-right">{t.finances.tableAmount}</TableHead>
                  <TableHead className="w-16"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((transaction) => (
                  <TableRow key={transaction.id}>
                    <TableCell>
                      <p className="font-medium">{transaction.title}</p>
                      {transaction.description ? <p className="mt-1 text-xs text-muted-foreground">{transaction.description}</p> : null}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          transaction.type === "income" ? "success" : transaction.type === "transfer" ? "secondary" : "danger"
                        }
                      >
                        {t.labels.transactionType[transaction.type]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {accounts.find((account) => account.id === transaction.account_id)?.name ?? "—"}
                      {transaction.type === "transfer" && transaction.target_account_id ? (
                        <span>
                          {" "}
                          → {accounts.find((account) => account.id === transaction.target_account_id)?.name ?? "?"}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {transaction.category ? (
                        <span className="inline-flex items-center gap-2 text-sm">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: transaction.category.color }} />
                          {transaction.category.name}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{t.finances.uncategorized}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {format(new Date(transaction.date), t.common.dateFull, { locale: dateLocale })}
                    </TableCell>
                    <TableCell className="text-right">
                      <p className="font-semibold">{formatMoney(transaction.amount, transaction.currency, moneyLocale)}</p>
                      {transaction.display_currency && transaction.display_currency !== transaction.currency ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatMoney(transaction.converted_amount ?? transaction.amount, transaction.display_currency, moneyLocale)}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" title={t.finances.deleteTransaction} onClick={() => deleteTransaction(transaction.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {t.finances.noMatches}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
