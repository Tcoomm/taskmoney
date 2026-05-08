"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { CATEGORY_TYPE_COLORS, categoryDisplayColor, normalizeCategoryName } from "@/lib/category-colors";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { useI18n } from "@/lib/i18n";
import { getStoredSetting, setStoredSetting } from "@/lib/storage/index";
import type { Account, Category, CurrencyCode, Transaction, TransactionType } from "@/lib/types";
import { cn, formatMoney, toNumber } from "@/lib/utils";

const transactionTypes: (TransactionType | "all")[] = ["all", "income", "expense", "transfer"];
type OperationColumn = TransactionType | "uncategorized";
const defaultOperationColumns: OperationColumn[] = ["income", "expense"];
const allOperationColumns: OperationColumn[] = ["income", "expense", "transfer", "uncategorized"];
const extraOperationColumns: OperationColumn[] = ["transfer", "uncategorized"];
const OPERATION_COLUMNS_STORAGE_KEY = "taskmoney.finances.operationColumns";
type CategoryFilter = "all" | "income" | "expense" | "unused" | "duplicates";
type Density = "compact" | "comfortable";

const PAGE_SIZE = 100;

function normalizeOperationColumns(value: unknown): OperationColumn[] {
  const parsed = Array.isArray(value) ? value : [];
  const unique = parsed.filter((item): item is OperationColumn => allOperationColumns.includes(item as OperationColumn));
  const merged = Array.from(new Set([...defaultOperationColumns, ...unique]));
  return merged.length ? merged : defaultOperationColumns;
}

function operationBadgeVariant(type: TransactionType | OperationColumn) {
  if (type === "income") return "success";
  if (type === "expense") return "danger";
  if (type === "transfer") return "transfer";
  return "secondary";
}

function levenshtein(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let last = i - 1;
    previous[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const old = previous[j];
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        last + (left[i - 1] === right[j - 1] ? 0 : 1)
      );
      last = old;
    }
  }
  return previous[right.length];
}

export function FinancesView() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [typeFilter, setTypeFilter] = useState<TransactionType | "all">("all");
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>("RUB");
  const [operationColumns, setOperationColumns] = useState<OperationColumn[]>(defaultOperationColumns);
  const [operationColumnsLoaded, setOperationColumnsLoaded] = useState(false);
  const [visibleCounts, setVisibleCounts] = useState<Record<OperationColumn, number>>({
    income: PAGE_SIZE,
    expense: PAGE_SIZE,
    transfer: PAGE_SIZE,
    uncategorized: PAGE_SIZE
  });
  const [density, setDensity] = useState<Density>("compact");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [transactionCategoryFilter, setTransactionCategoryFilter] = useState<"all" | string>("all");
  const [categorySearch, setCategorySearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [categoryEditOpen, setCategoryEditOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<Set<number>>(new Set());
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState("");
  const [mergeNewName, setMergeNewName] = useState("");
  const { dateLocale, moneyLocale, t } = useI18n();
  const [transactionForm, setTransactionForm] = useState({
    type: "expense" as TransactionType,
    amount: "",
    currency: "RUB" as CurrencyCode,
    category_id: "",
    title: "",
    description: "",
    date: new Date().toISOString().slice(0, 10)
  });
  const [editTransactionForm, setEditTransactionForm] = useState({
    type: "expense" as TransactionType,
    amount: "",
    currency: "RUB" as CurrencyCode,
    category_id: "",
    title: "",
    description: "",
    date: new Date().toISOString().slice(0, 10)
  });
  const [categoryForm, setCategoryForm] = useState({
    name: "",
    type: "expense" as Category["type"],
    color: CATEGORY_TYPE_COLORS.expense,
    icon: "wallet"
  });
  const [categoryEditForm, setCategoryEditForm] = useState({
    name: "",
    type: "expense" as Category["type"],
    color: CATEGORY_TYPE_COLORS.expense,
    icon: "wallet"
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [nextTransactions, nextCategories, nextAccounts, currencySettings] = await Promise.all([
        api.transactions.list("all"),
        api.categories.list("all"),
        api.accounts.list(),
        api.currency.settings()
      ]);
      const normalizedCategories = nextCategories.map((category) => ({
        ...category,
        color: categoryDisplayColor(category)
      }));
      const colorFixes = normalizedCategories.filter((category, index) => category.color !== nextCategories[index].color);
      if (colorFixes.length) {
        await Promise.all(colorFixes.map((category) => api.categories.update(category.id, { color: category.color })));
      }
      setTransactions(nextTransactions);
      setCategories(normalizedCategories);
      setAccounts(nextAccounts);
      setDisplayCurrency(currencySettings.displayCurrency);
      setTransactionForm((current) => ({ ...current, currency: currencySettings.displayCurrency }));
      setError("");
    } catch (err) {
      setError(t.finances.loadError);
    } finally {
      setLoading(false);
    }
  }, [t.finances.loadError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    let cancelled = false;
    getStoredSetting(OPERATION_COLUMNS_STORAGE_KEY)
      .then((stored) => {
        if (cancelled) return;
        if (stored) {
          try {
            setOperationColumns(normalizeOperationColumns(JSON.parse(stored)));
          } catch {
            setOperationColumns(defaultOperationColumns);
          }
        }
        setOperationColumnsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setOperationColumnsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!operationColumnsLoaded) return;
    setStoredSetting(OPERATION_COLUMNS_STORAGE_KEY, JSON.stringify(operationColumns)).catch(() => undefined);
  }, [operationColumns, operationColumnsLoaded]);

  useEffect(() => {
    if (!operationColumnsLoaded) return;
    const hasTransfers = transactions.some((transaction) => transaction.type === "transfer");
    if (hasTransfers && !operationColumns.includes("transfer")) {
      setOperationColumns((current) => normalizeOperationColumns([...current, "transfer"]));
    }
  }, [operationColumns, operationColumnsLoaded, transactions]);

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
      .filter((transaction) => (typeFilter === "all" ? transaction.type === "expense" : transaction.type === typeFilter))
      .forEach((transaction) => {
        const label = format(new Date(transaction.date), t.common.dateShort, { locale: dateLocale });
        grouped.set(label, (grouped.get(label) ?? 0) + toNumber(transaction.converted_amount ?? transaction.amount));
      });
    return Array.from(grouped.entries()).map(([date, amount]) => ({ date, amount }));
  }, [dateLocale, t.common.dateShort, transactions, typeFilter]);

  const activeAccounts = accounts.filter((account) => account.is_active);
  const categoryById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const categoryStats = useMemo(() => {
    const counts = new Map<number, number>();
    transactions.forEach((transaction) => {
      if (transaction.category_id) counts.set(transaction.category_id, (counts.get(transaction.category_id) ?? 0) + 1);
    });
    return counts;
  }, [transactions]);
  const categoriesByUsage = useMemo(
    () =>
      [...categories].sort((left, right) => {
        const usageDiff = (categoryStats.get(right.id) ?? 0) - (categoryStats.get(left.id) ?? 0);
        if (usageDiff) return usageDiff;
        const typeDiff = left.type.localeCompare(right.type);
        if (typeDiff) return typeDiff;
        return left.name.localeCompare(right.name, undefined, { sensitivity: "base" });
      }),
    [categories, categoryStats]
  );
  const availableCategories = categoriesByUsage.filter((category) => category.type === transactionForm.type);
  const availableEditCategories = categoriesByUsage.filter((category) => category.type === editTransactionForm.type);
  const duplicateCategoryIds = useMemo(() => {
    const groups = new Map<string, Category[]>();
    categories.forEach((category) => {
      const key = `${category.type}:${normalizeCategoryName(category.name)}`;
      groups.set(key, [...(groups.get(key) ?? []), category]);
    });
    const ids = new Set<number>();
    groups.forEach((group) => {
      if (group.length > 1) group.forEach((category) => ids.add(category.id));
    });
    categories.forEach((category) => {
      const normalized = normalizeCategoryName(category.name);
      if (!normalized) return;
      const similar = categories.some((candidate) => {
        if (candidate.id === category.id || candidate.type !== category.type) return false;
        const other = normalizeCategoryName(candidate.name);
        if (!other || Math.abs(other.length - normalized.length) > 2) return false;
        return levenshtein(normalized, other) <= 2;
      });
      if (similar) ids.add(category.id);
    });
    return ids;
  }, [categories]);
  const duplicateSuggestions = useMemo(() => {
    const suggestions: Category[][] = [];
    const used = new Set<number>();
    categories.forEach((category) => {
      if (used.has(category.id)) return;
      const normalized = normalizeCategoryName(category.name);
      const group = categories.filter((candidate) => {
        if (candidate.id === category.id || candidate.type !== category.type) return false;
        const other = normalizeCategoryName(candidate.name);
        return other === normalized || (!!other && !!normalized && Math.abs(other.length - normalized.length) <= 2 && levenshtein(normalized, other) <= 2);
      });
      if (group.length) {
        const fullGroup = [category, ...group];
        fullGroup.forEach((item) => used.add(item.id));
        suggestions.push(fullGroup);
      }
    });
    return suggestions.slice(0, 5);
  }, [categories]);
  const visibleCategories = useMemo(() => {
    const query = categorySearch.trim().toLowerCase();
    return categoriesByUsage.filter((category) => {
      if (categoryFilter === "income" && category.type !== "income") return false;
      if (categoryFilter === "expense" && category.type !== "expense") return false;
      if (categoryFilter === "unused" && categoryStats.get(category.id)) return false;
      if (categoryFilter === "duplicates" && !duplicateCategoryIds.has(category.id)) return false;
      if (!query) return true;
      return category.name.toLowerCase().includes(query);
    });
  }, [categoriesByUsage, categoryFilter, categorySearch, categoryStats, duplicateCategoryIds]);

  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return transactions.filter((transaction) => {
      if (typeFilter !== "all" && transaction.type !== typeFilter) return false;
      if (transactionCategoryFilter !== "all" && String(transaction.category_id ?? "") !== transactionCategoryFilter) return false;
      const date = transaction.date.slice(0, 10);
      if (dateFrom && date < dateFrom) return false;
      if (dateTo && date > dateTo) return false;
      if (!query) return true;
      const categoryName =
        categoryById.get(transaction.category_id ?? -1)?.name ?? transaction.category?.name ?? "";
      return [transaction.title, transaction.description, categoryName, date]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [categoryById, dateFrom, dateTo, searchQuery, transactionCategoryFilter, transactions, typeFilter]);

  const operationsByColumn = useMemo<Record<OperationColumn, Transaction[]>>(
    () => ({
      income: filteredTransactions.filter((transaction) => transaction.type === "income"),
      expense: filteredTransactions.filter((transaction) => transaction.type === "expense"),
      transfer: filteredTransactions.filter((transaction) => transaction.type === "transfer"),
      uncategorized: filteredTransactions.filter((transaction) => transaction.type !== "transfer" && !transaction.category_id)
    }),
    [filteredTransactions]
  );
  const nextOperationColumn = extraOperationColumns.find((column) => !operationColumns.includes(column));

  async function createTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.transactions.create({
        type: transactionForm.type,
        amount: Number(transactionForm.amount),
        currency: transactionForm.currency,
        account_id: activeAccounts[0]?.id ?? null,
        target_account_id: null,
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
      const nextCategory = {
        ...categoryForm,
        name: categoryForm.name.trim(),
        color: categoryDisplayColor(categoryForm)
      };
      await api.categories.create(nextCategory);
      setCategoryForm({ name: "", type: "expense", color: CATEGORY_TYPE_COLORS.expense, icon: "wallet" });
      await loadData();
    } catch (err) {
      setError(t.finances.createCategoryError);
    }
  }

  function openEditCategory(category: Category) {
    setEditingCategoryId(category.id);
    setCategoryEditForm({
      name: category.name,
      type: category.type,
      color: categoryDisplayColor(category),
      icon: category.icon
    });
    setCategoryEditOpen(true);
  }

  async function saveEditedCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingCategoryId) return;
    try {
      await api.categories.update(editingCategoryId, categoryEditForm);
      setCategoryEditOpen(false);
      setEditingCategoryId(null);
      await loadData();
    } catch {
      setError(t.finances.createCategoryError);
    }
  }

  async function deleteCategory(category: Category) {
    if (!window.confirm(t.finances.deleteCategoryConfirm)) return;
    try {
      await api.categories.delete(category.id);
      await loadData();
    } catch {
      setError(t.finances.createCategoryError);
    }
  }

  async function deleteTransaction(id: number) {
    if (!window.confirm(t.finances.deleteTransactionConfirm)) return;
    await api.transactions.delete(id);
    setTransactions((current) => current.filter((transaction) => transaction.id !== id));
  }

  function openEditTransaction(transaction: Transaction) {
    setEditingTransaction(transaction);
    setEditTransactionForm({
      type: transaction.type,
      amount: String(transaction.originalAmount ?? transaction.amount),
      currency: transaction.originalCurrency ?? transaction.currency,
      category_id: transaction.category_id ? String(transaction.category_id) : "",
      title: transaction.title,
      description: transaction.description ?? "",
      date: transaction.date
    });
    setEditOpen(true);
  }

  async function saveEditedTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingTransaction) return;
    try {
      const updated = await api.transactions.update(editingTransaction.id, {
        type: editTransactionForm.type,
        kind: editTransactionForm.type,
        amount: Number(editTransactionForm.amount),
        currency: editTransactionForm.currency,
        account_id: editingTransaction.account_id ?? activeAccounts[0]?.id ?? null,
        target_account_id: null,
        category_id:
          editTransactionForm.type === "transfer" || !editTransactionForm.category_id
            ? null
            : Number(editTransactionForm.category_id),
        title: editTransactionForm.title,
        description: editTransactionForm.description || null,
        date: editTransactionForm.date
      });
      setTransactions((current) => current.map((transaction) => (transaction.id === updated.id ? updated : transaction)));
      setEditOpen(false);
      setEditingTransaction(null);
      await loadData();
    } catch {
      setError(t.finances.createTransactionError);
    }
  }

  async function updateTransactionCategory(transaction: Transaction, categoryId: string) {
    try {
      const updated = await api.transactions.update(transaction.id, { category_id: categoryId ? Number(categoryId) : null });
      setTransactions((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setError("");
    } catch {
      setError(t.finances.createCategoryError);
    }
  }

  function addOperationColumn() {
    if (!nextOperationColumn) return;
    setOperationColumns((current) => normalizeOperationColumns([...current, nextOperationColumn]));
  }

  function removeOperationColumn(column: OperationColumn) {
    if (defaultOperationColumns.includes(column)) return;
    setOperationColumns((current) => normalizeOperationColumns(current.filter((item) => item !== column)));
  }

  function showMore(column: OperationColumn) {
    setVisibleCounts((current) => ({ ...current, [column]: (current[column] ?? PAGE_SIZE) + PAGE_SIZE }));
  }

  function toggleCategorySelection(id: number) {
    setSelectedCategoryIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function openMergeFor(ids: number[]) {
    setSelectedCategoryIds(new Set(ids));
    const firstTarget = ids[0] ? String(ids[0]) : "";
    setMergeTargetId(firstTarget);
    setMergeNewName("");
    setMergeOpen(true);
  }

  async function mergeCategories(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sourceCategories = categories.filter((category) => selectedCategoryIds.has(category.id));
    if (sourceCategories.length < 2) return;
    const categoryTypes = new Set(sourceCategories.map((category) => category.type));
    if (categoryTypes.size > 1) {
      setError(t.finances.mergeSameTypeOnly);
      return;
    }
    try {
      let targetId = mergeTargetId ? Number(mergeTargetId) : null;
      if (mergeNewName.trim()) {
        const created = await api.categories.create({
          name: mergeNewName.trim(),
          type: sourceCategories[0].type,
          color: categoryDisplayColor({
            name: mergeNewName.trim(),
            type: sourceCategories[0].type,
            color: ""
          }),
          icon: "wallet"
        });
        targetId = created.id;
      }
      if (!targetId) return;
      const sourceIds = sourceCategories.map((category) => category.id).filter((id) => id !== targetId);
      await Promise.all(
        transactions
          .filter((transaction) => transaction.category_id && sourceIds.includes(transaction.category_id))
          .map((transaction) => api.transactions.update(transaction.id, { category_id: targetId }))
      );
      await Promise.all(sourceIds.map((id) => api.categories.delete(id)));
      setSelectedCategoryIds(new Set());
      setMergeOpen(false);
      setMergeTargetId("");
      setMergeNewName("");
      await loadData();
    } catch {
      setError(t.finances.mergeCategoryError);
    }
  }

  function operationColumnTitle(column: OperationColumn) {
    if (column === "income") return t.finances.income;
    if (column === "expense") return t.finances.expenses;
    if (column === "transfer") return t.finances.movements;
    return t.finances.uncategorizedColumn;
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
          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t.finances.editTransaction}</DialogTitle>
                <DialogDescription>{t.finances.addTransactionDescription}</DialogDescription>
              </DialogHeader>
              <form className="space-y-4" onSubmit={saveEditedTransaction}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>{t.finances.type}</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={editTransactionForm.type}
                      onChange={(event) =>
                        setEditTransactionForm({
                          ...editTransactionForm,
                          type: event.target.value as TransactionType,
                          category_id: ""
                        })
                      }
                    >
                      <option value="income">{t.labels.transactionType.income}</option>
                      <option value="expense">{t.labels.transactionType.expense}</option>
                      <option value="transfer">{t.labels.transactionType.transfer}</option>
                    </select>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[1fr_112px]">
                    <div className="space-y-2">
                      <Label>{t.finances.amount}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editTransactionForm.amount}
                        onChange={(event) => setEditTransactionForm({ ...editTransactionForm, amount: event.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t.finances.currency}</Label>
                      <select
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={editTransactionForm.currency}
                        onChange={(event) =>
                          setEditTransactionForm({ ...editTransactionForm, currency: event.target.value as CurrencyCode })
                        }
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
                <div className="space-y-2">
                  <Label>{t.finances.transactionTitle}</Label>
                  <Input
                    value={editTransactionForm.title}
                    onChange={(event) => setEditTransactionForm({ ...editTransactionForm, title: event.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {editTransactionForm.type !== "transfer" ? (
                    <div className="space-y-2">
                      <Label>{t.finances.category}</Label>
                      <select
                        className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        value={editTransactionForm.category_id}
                        onChange={(event) =>
                          setEditTransactionForm({ ...editTransactionForm, category_id: event.target.value })
                        }
                      >
                        <option value="">{t.finances.uncategorized}</option>
                        {availableEditCategories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div className="space-y-2">
                    <Label>{t.finances.date}</Label>
                    <Input
                      type="date"
                      value={editTransactionForm.date}
                      onChange={(event) => setEditTransactionForm({ ...editTransactionForm, date: event.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t.finances.description}</Label>
                  <Textarea
                    value={editTransactionForm.description}
                    onChange={(event) => setEditTransactionForm({ ...editTransactionForm, description: event.target.value })}
                  />
                </div>
                <Button type="submit" className="w-full">
                  <Check className="h-4 w-4" />
                  {t.finances.saveTransaction}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={categoryEditOpen} onOpenChange={setCategoryEditOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t.finances.editCategory}</DialogTitle>
                <DialogDescription>{t.finances.categoryEditDescription}</DialogDescription>
              </DialogHeader>
              <form className="space-y-4" onSubmit={saveEditedCategory}>
                <div className="space-y-2">
                  <Label>{t.finances.categoryName}</Label>
                  <Input
                    value={categoryEditForm.name}
                    onChange={(event) => setCategoryEditForm({ ...categoryEditForm, name: event.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>{t.finances.type}</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={categoryEditForm.type}
                      onChange={(event) =>
                        setCategoryEditForm({
                          ...categoryEditForm,
                          type: event.target.value as Category["type"],
                          color: CATEGORY_TYPE_COLORS[event.target.value as Category["type"]]
                        })
                      }
                    >
                      <option value="income">{t.labels.transactionType.income}</option>
                      <option value="expense">{t.labels.transactionType.expense}</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t.finances.categoryColor}</Label>
                    <Input
                      type="color"
                      value={categoryEditForm.color}
                      onChange={(event) => setCategoryEditForm({ ...categoryEditForm, color: event.target.value })}
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full">
                  <Check className="h-4 w-4" />
                  {t.finances.saveCategory}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={mergeOpen} onOpenChange={setMergeOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t.finances.mergeCategories}</DialogTitle>
                <DialogDescription>{t.finances.mergeDescription}</DialogDescription>
              </DialogHeader>
              <form className="space-y-4" onSubmit={mergeCategories}>
                <div className="rounded-md border bg-muted/40 p-3">
                  <p className="text-xs font-medium text-muted-foreground">{t.finances.sourceCategories}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {categories
                      .filter((category) => selectedCategoryIds.has(category.id))
                      .map((category) => (
                        <Badge key={category.id} variant={category.type === "income" ? "success" : "danger"}>
                          {category.name}
                        </Badge>
                      ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t.finances.targetCategory}</Label>
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={mergeTargetId}
                    onChange={(event) => setMergeTargetId(event.target.value)}
                  >
                    <option value="">{t.finances.chooseTargetCategory}</option>
                    {categories
                      .filter((category) => {
                        const selected = categories.find((item) => selectedCategoryIds.has(item.id));
                        return !selected || selected.type === category.type;
                      })
                      .map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>{t.finances.createTargetCategory}</Label>
                  <Input
                    value={mergeNewName}
                    placeholder={t.finances.categoryName}
                    onChange={(event) => setMergeNewName(event.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={selectedCategoryIds.size < 2 || (!mergeTargetId && !mergeNewName.trim())}>
                  <Check className="h-4 w-4" />
                  {t.finances.mergeSelected}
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

      <section className="grid gap-4 xl:grid-cols-[1fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle>{t.finances.expenseChart}</CardTitle>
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
          <CardHeader className="gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>{t.finances.categories}</CardTitle>
              <Button
                variant="outline"
                size="sm"
                disabled={selectedCategoryIds.size < 2}
                onClick={() => {
                  const ids = Array.from(selectedCategoryIds);
                  openMergeFor(ids);
                }}
              >
                {t.finances.mergeCategories}
              </Button>
            </div>
            <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_150px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  value={categorySearch}
                  placeholder={t.finances.searchCategories}
                  onChange={(event) => setCategorySearch(event.target.value)}
                />
              </div>
              <select
                className="h-10 rounded-md border bg-background px-3 text-sm"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value as CategoryFilter)}
              >
                <option value="all">{t.finances.categoryFilterAll}</option>
                <option value="income">{t.finances.income}</option>
                <option value="expense">{t.finances.expenses}</option>
                <option value="unused">{t.finances.categoryFilterUnused}</option>
                <option value="duplicates">{t.finances.categoryFilterDuplicates}</option>
              </select>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="grid gap-2 md:grid-cols-[minmax(0,1fr)_132px_38px] md:items-center" onSubmit={createCategory}>
              <Input
                aria-label={t.finances.categoryName}
                placeholder={t.finances.categoryPlaceholder}
                value={categoryForm.name}
                onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })}
                required
              />
              <select
                className="h-9 rounded-md border bg-background px-3 text-sm"
                aria-label={t.finances.type}
                value={categoryForm.type}
                onChange={(event) =>
                  setCategoryForm({
                    ...categoryForm,
                    type: event.target.value as Category["type"],
                    color: CATEGORY_TYPE_COLORS[event.target.value as Category["type"]]
                  })
                }
              >
                <option value="income">{t.labels.transactionType.income}</option>
                <option value="expense">{t.labels.transactionType.expense}</option>
              </select>
              <Button type="submit" size="icon" title={t.finances.createCategory} className="h-9 w-full md:w-9">
                <Plus className="h-4 w-4" />
              </Button>
            </form>
            {duplicateSuggestions.length ? (
              <div className="space-y-2 rounded-md border bg-background/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">{t.finances.duplicateSuggestions}</p>
                {duplicateSuggestions.map((group) => (
                  <div key={group.map((category) => category.id).join("-")} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted-foreground">{group.map((category) => category.name).join(" / ")}</span>
                    <Button variant="outline" size="sm" onClick={() => openMergeFor(group.map((category) => category.id))}>
                      {t.finances.merge}
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
              {visibleCategories.length ? (
                visibleCategories.map((category) => {
                  const count = categoryStats.get(category.id) ?? 0;
                  const selected = selectedCategoryIds.has(category.id);
                  return (
                    <div
                      key={category.id}
                      className={cn(
                        "grid grid-cols-[22px_minmax(0,1fr)_74px_48px_92px] items-center gap-2 rounded-md border bg-secondary/35 px-2 py-1.5 text-xs",
                        selected && "border-primary bg-primary/10"
                      )}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-foreground"
                        checked={selected}
                        aria-label={t.finances.selectCategory}
                        onChange={() => toggleCategorySelection(category.id)}
                      />
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/20"
                          style={{ backgroundColor: category.color }}
                        />
                        <span className="truncate font-medium">{category.name}</span>
                      </div>
                      <Badge variant={category.type === "income" ? "success" : "danger"} className="justify-center">
                        {t.labels.transactionType[category.type]}
                      </Badge>
                      <span className="text-right text-muted-foreground">{count}</span>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title={t.finances.mergeCategories}
                          onClick={() => openMergeFor(Array.from(new Set([...Array.from(selectedCategoryIds), category.id])))}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title={t.finances.editCategory}
                          onClick={() => openEditCategory(category)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title={t.finances.deleteCategory}
                          onClick={() => deleteCategory(category)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                  {t.finances.noCategories}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>{t.finances.transactions}</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                {t.finances.operationColumns} · {t.finances.shownOperations(filteredTransactions.length)}
              </p>
            </div>
            <Button variant="outline" onClick={addOperationColumn} disabled={!nextOperationColumn}>
              <Plus className="h-4 w-4" />
              {t.finances.addOperationColumn}
            </Button>
          </div>
          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_140px_160px_160px_150px_132px_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={searchQuery}
                placeholder={t.finances.searchTransactions}
                aria-label={t.finances.searchTransactions}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </div>
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as TransactionType | "all")}
              aria-label={t.finances.type}
            >
              {transactionTypes.map((item) => (
                <option key={item} value={item}>
                  {t.labels.transactionType[item]}
                </option>
              ))}
            </select>
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={transactionCategoryFilter}
              onChange={(event) => setTransactionCategoryFilter(event.target.value)}
              aria-label={t.finances.category}
            >
              <option value="all">{t.finances.categoryFilterAll}</option>
              {categoriesByUsage.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name} · {categoryStats.get(category.id) ?? 0}
                </option>
              ))}
            </select>
            <Input
              type="date"
              value={dateFrom}
              aria-label={t.finances.dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
            />
            <Input
              type="date"
              value={dateTo}
              aria-label={t.finances.dateTo}
              onChange={(event) => setDateTo(event.target.value)}
            />
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={density}
              onChange={(event) => setDensity(event.target.value as Density)}
              aria-label={t.finances.density}
            >
              <option value="compact">{t.finances.compactDensity}</option>
              <option value="comfortable">{t.finances.comfortableDensity}</option>
            </select>
            <Button
              variant="outline"
              disabled={!searchQuery && !dateFrom && !dateTo && typeFilter === "all" && transactionCategoryFilter === "all"}
              onClick={() => {
                setSearchQuery("");
                setDateFrom("");
                setDateTo("");
                setTypeFilter("all");
                setTransactionCategoryFilter("all");
              }}
            >
              <X className="h-4 w-4" />
              {t.finances.clearFilters}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {error ? <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
          {loading ? (
            <p className="text-sm text-muted-foreground">{t.finances.loading}</p>
          ) : transactions.length ? (
            <div
              className={cn(
                "grid gap-4",
                operationColumns.length === 2 && "xl:grid-cols-2",
                operationColumns.length === 3 && "xl:grid-cols-3",
                operationColumns.length >= 4 && "xl:grid-cols-4"
              )}
            >
              {operationColumns.map((column) => {
                const columnTransactions = operationsByColumn[column];
                const columnTotal = columnTransactions.reduce(
                  (sum, transaction) => sum + toNumber(transaction.converted_amount ?? transaction.amount),
                  0
                );
                return (
                  <section
                    key={column}
                    className={cn(
                      "min-w-0 overflow-hidden rounded-xl border bg-background/50",
                      column === "income" && "border-t-emerald-500/45",
                      column === "expense" && "border-t-rose-500/45",
                      column === "transfer" && "border-t-[#EFBF04]/50"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3 border-b p-3">
                      <div>
                        <h3 className="font-semibold">{operationColumnTitle(column)}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">{t.finances.shownOperations(columnTransactions.length)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={operationBadgeVariant(column)}
                          className="whitespace-nowrap"
                        >
                          {t.finances.columnTotal}: {formatMoney(columnTotal, displayCurrency, moneyLocale)}
                        </Badge>
                        {!defaultOperationColumns.includes(column) ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            title={t.finances.removeOperationColumn}
                            onClick={() => removeOperationColumn(column)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <div className="max-h-[72vh] space-y-1 overflow-y-auto p-2 pr-1">
                      {columnTransactions.length ? (
                        <>
                          {columnTransactions.slice(0, visibleCounts[column] ?? PAGE_SIZE).map((transaction) => {
                            const categoryName =
                              categoryById.get(transaction.category_id ?? -1)?.name ??
                              transaction.category?.name ??
                              t.finances.uncategorized;
                            const description = transaction.description?.trim() || transaction.title;
                            const signedAmount =
                              transaction.type === "expense"
                                ? `-${formatMoney(transaction.amount, transaction.currency, moneyLocale)}`
                                : transaction.type === "income"
                                  ? `+${formatMoney(transaction.amount, transaction.currency, moneyLocale)}`
                                  : formatMoney(transaction.amount, transaction.currency, moneyLocale);
                            return (
                              <article
                                key={transaction.id}
                                className={cn(
                                  "grid gap-2 rounded-md border bg-card px-3 text-sm md:grid-cols-[72px_minmax(0,1fr)_112px_124px_64px] md:items-center",
                                  density === "compact" ? "py-2" : "py-3"
                                )}
                              >
                                <Badge
                                  variant={operationBadgeVariant(transaction.type)}
                                  className="w-fit"
                                >
                                  {t.labels.transactionType[transaction.type]}
                                </Badge>
                                <div className="min-w-0">
                                  <p className="truncate font-semibold">{categoryName}</p>
                                  <p className="truncate text-xs text-muted-foreground">{description}</p>
                                </div>
                                <time className="text-xs text-muted-foreground">
                                  {format(new Date(transaction.date), t.common.dateShortYear, { locale: dateLocale })}
                                </time>
                                <div className="text-left md:text-right">
                                  <p
                                    className={cn(
                                      "font-semibold",
                                      transaction.type === "income" && "text-emerald-600",
                                      transaction.type === "expense" && "text-rose-600",
                                      transaction.type === "transfer" && "text-[#EFBF04]"
                                    )}
                                  >
                                    {signedAmount}
                                  </p>
                                  {transaction.display_currency && transaction.display_currency !== transaction.currency ? (
                                    <p className="text-xs text-muted-foreground">
                                      {formatMoney(
                                        transaction.converted_amount ?? transaction.amount,
                                        transaction.display_currency,
                                        moneyLocale
                                      )}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    title={t.finances.editTransaction}
                                    onClick={() => openEditTransaction(transaction)}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    title={t.finances.deleteTransaction}
                                    onClick={() => deleteTransaction(transaction.id)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                  </Button>
                                </div>
                              </article>
                            );
                          })}
                          {columnTransactions.length > (visibleCounts[column] ?? PAGE_SIZE) ? (
                            <Button variant="outline" size="sm" className="w-full" onClick={() => showMore(column)}>
                              {t.finances.showMore}
                            </Button>
                          ) : null}
                        </>
                      ) : (
                        <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                          {t.finances.noMatches}
                        </p>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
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
