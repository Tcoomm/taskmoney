import { convertCurrency, createFallbackRates, fetchCbrRates, getConversionQuote } from "@/lib/currency";
import { suggestCategory } from "@/lib/bank-import/categorization";
import type { CommitBankImportInput, CommitBankImportResult } from "@/lib/bank-import/types";
import { categoryDisplayColor } from "@/lib/category-colors";
import { createDefaultCategories, createEmptyData, type LocalData } from "@/lib/local-data";
import { exchangeBalanceProvider } from "@/lib/providers/exchange-balance-provider";
import { supportedWalletNetworks, walletBalanceProvider } from "@/lib/providers/wallet-balance-provider";
import { readStoredState, resetStoredState, writeStoredState } from "@/lib/storage/index";
import type {
  Account,
  AssetBalance,
  BankImport,
  BankTransaction,
  BillingPeriod,
  Category,
  CategoryAmount,
  CryptoNetwork,
  CryptoWallet,
  CurrencyCode,
  CurrencyRateEntry,
  DailyExpensePoint,
  DashboardSummary,
  Debt,
  DebtStatus,
  DebtType,
  ExchangeAccount,
  ExchangeEnvironment,
  ExchangeRates,
  ExchangeProvider,
  FinancialInsight,
  Goal,
  MonthlyCashflowPoint,
  NetWorthSummary,
  Subscription,
  Task,
  TaskPriority,
  TaskStatus,
  Transaction,
  TransactionType,
  User
} from "@/lib/types";

const DEFAULT_CURRENCY: CurrencyCode = "RUB";

const nowIso = () => new Date().toISOString();

function roundMoney(value: number) {
  return Number.isFinite(value) ? Number(value.toFixed(2)) : 0;
}

function numberValue(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(parsed) ? Number(parsed) : 0;
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  try {
    return JSON.stringify(error);
  } catch {
    return fallback;
  }
}

async function readRawState(): Promise<LocalData | null> {
  return readStoredState();
}

async function writeRawState(data: LocalData): Promise<void> {
  return writeStoredState(data);
}

function normalizeExchangeRates(rates: ExchangeRates | undefined, displayCurrency: CurrencyCode): ExchangeRates {
  const fallback = createFallbackRates();
  return {
    ...fallback,
    ...(rates ?? {}),
    display_currency: displayCurrency,
    rates: {
      ...fallback.rates,
      ...(rates?.rates ?? {})
    }
  };
}

function currencyRateEntries(exchangeRates: ExchangeRates, created = nowIso()): CurrencyRateEntry[] {
  return Object.keys(exchangeRates.rates).flatMap((fromCode, index) => {
    const fromCurrency = fromCode as CurrencyCode;
    return Object.keys(exchangeRates.rates).map((toCode, nestedIndex) => {
      const toCurrency = toCode as CurrencyCode;
      const quote = getConversionQuote(fromCurrency, toCurrency, exchangeRates);
      return {
        id: index * 100 + nestedIndex + 1,
        fromCurrency,
        toCurrency,
        rate: Number(quote.rate.toFixed(8)),
        date: quote.date,
        source: quote.source,
        createdAt: created
      };
    });
  });
}

function normalizeTransaction(transaction: Transaction): Transaction {
  const raw = { ...transaction };
  const rawRecord = raw as Transaction & Record<string, unknown>;
  delete raw.category;
  delete raw.converted_amount;
  delete raw.display_currency;
  const type = (raw.kind ?? raw.type ?? "expense") as TransactionType;
  const originalCurrency = (raw.originalCurrency ?? rawRecord.original_currency ?? raw.currency ?? DEFAULT_CURRENCY) as CurrencyCode;
  const originalAmount = roundMoney(
    numberValue(raw.originalAmount ?? (rawRecord.original_amount as string | number | null | undefined) ?? raw.amount)
  );
  const baseCurrency = (raw.baseCurrency ?? rawRecord.base_currency ?? raw.display_currency ?? DEFAULT_CURRENCY) as CurrencyCode;
  const quote = getConversionQuote(originalCurrency, baseCurrency, createFallbackRates());
  const exchangeRate = numberValue(raw.exchangeRate ?? (rawRecord.exchange_rate as string | number | null | undefined) ?? quote.rate) || 1;
  const baseAmount = roundMoney(
    numberValue(raw.baseAmount ?? (rawRecord.base_amount as string | number | null | undefined) ?? originalAmount * exchangeRate)
  );
  return {
    ...raw,
    type,
    kind: type,
    amount: originalAmount,
    currency: originalCurrency,
    originalAmount,
    originalCurrency,
    baseAmount,
    baseCurrency,
    exchangeRate,
    exchangeRateDate: (raw.exchangeRateDate ?? rawRecord.exchange_rate_date ?? null) as string | null,
    exchangeRateSource: (raw.exchangeRateSource ?? rawRecord.exchange_rate_source ?? quote.source) as Transaction["exchangeRateSource"],
    category_id: type === "transfer" ? null : raw.category_id ?? null,
    account_id: raw.account_id ?? null,
    target_account_id: raw.target_account_id ?? null,
    source: raw.source ?? "manual",
    transfer_group_id: raw.transfer_group_id ?? null,
    linked_transaction_id: raw.linked_transaction_id ?? null,
    raw_description: raw.raw_description ?? raw.description ?? null,
    updated_at: raw.updated_at ?? raw.created_at ?? nowIso()
  };
}

function isCryptoNetwork(value: string): value is CryptoNetwork {
  return supportedWalletNetworks.includes(value as CryptoNetwork);
}

function maskApiKey(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.length > 8 ? `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}` : trimmed;
}

function normalizeWalletBalances(wallet: CryptoWallet) {
  const balances = wallet.balances ?? [];
  const hasLegacyMockBalances = balances.some(
    (balance) =>
      balance.source_type === "wallet" &&
      (balance.asset_symbol === "USDC" ||
        (["ETH", "BNB"].includes(balance.asset_symbol) && numberValue(balance.amount) > 100))
  );
  return hasLegacyMockBalances ? [] : balances;
}

function normalizeState(state: LocalData): LocalData {
  const empty = createEmptyData();
  const profile = {
    ...empty.profile,
    ...(state.profile ?? {})
  };
  const displayCurrency = (profile.display_currency ?? state.exchangeRates?.display_currency ?? DEFAULT_CURRENCY) as CurrencyCode;
  profile.display_currency = displayCurrency;
  const exchangeRates = normalizeExchangeRates(state.exchangeRates, displayCurrency);
  const accounts = (state.accounts?.length ? state.accounts : empty.accounts).map((account) => ({
    ...account,
    currency: (account.currency ?? displayCurrency) as CurrencyCode,
    balance: roundMoney(numberValue(account.balance)),
    is_active: account.is_active ?? true,
    updated_at: account.updated_at ?? account.created_at ?? nowIso()
  }));
  const currentCategories = (state.categories ?? []).filter((category) => category.type === "income" || category.type === "expense");
  let categoryIdCursor = Math.max(state.nextId ?? 100, ...currentCategories.map((category) => Number(category.id) || 0));
  const defaultCategories = createDefaultCategories(profile.id);
  const missingCategories = defaultCategories
    .filter(
      (defaultCategory) =>
        !currentCategories.some(
          (category) => category.type === defaultCategory.type && category.name.toLowerCase() === defaultCategory.name.toLowerCase()
        )
    )
    .map((category) => ({ ...category, id: (categoryIdCursor += 1), user_id: profile.id }));
  const categories = [...currentCategories, ...missingCategories];
  const transactions = (state.transactions ?? []).map(normalizeTransaction).map((transaction) => {
    if (transaction.type === "transfer" || transaction.category_id) return transaction;
    const category = suggestCategory(
      [transaction.title, transaction.description, transaction.raw_description].filter(Boolean).join(" "),
      categories,
      transaction.type
    );
    return category ? { ...transaction, category_id: category.id } : transaction;
  });

  return {
    ...empty,
    ...state,
    profile,
    accounts,
    tasks: state.tasks ?? [],
    categories,
    transactions,
    goals: state.goals ?? [],
    debts: state.debts ?? [],
    subscriptions: state.subscriptions ?? [],
    cryptoWallets: (state.cryptoWallets ?? []).map((wallet) => {
      const balances = normalizeWalletBalances(wallet);
      return {
        ...wallet,
        networks: (wallet.networks?.length ? wallet.networks : ["ethereum"]).filter(isCryptoNetwork),
        balances,
        last_updated_at: balances.length ? wallet.last_updated_at ?? null : null
      };
    }),
    exchangeAccounts: (state.exchangeAccounts ?? []).map((account) => {
      const rawAccount = account as Partial<ExchangeAccount>;
      const apiKey = rawAccount.api_key ?? rawAccount.api_key_hint ?? "";
      const hasLegacyMockBalances = !rawAccount.balance_source && Boolean(rawAccount.balances?.length);
      return {
        ...account,
        environment: rawAccount.environment ?? "mainnet",
        api_key: apiKey,
        api_secret: rawAccount.api_secret ?? "",
        api_key_hint: rawAccount.api_key_hint ?? maskApiKey(apiKey),
        balances: hasLegacyMockBalances ? [] : rawAccount.balances ?? [],
        last_updated_at: hasLegacyMockBalances ? null : rawAccount.last_updated_at ?? null,
        balance_source: hasLegacyMockBalances ? "cached" : rawAccount.balance_source ?? "cached",
        last_error: rawAccount.last_error ?? null,
        read_only_confirmed: Boolean(rawAccount.read_only_confirmed)
      };
    }),
    exchangeRates,
    bankImports: state.bankImports ?? [],
    bankTransactions: state.bankTransactions ?? [],
    netWorthSnapshots: state.netWorthSnapshots ?? [],
    currencyRates: state.currencyRates?.length ? state.currencyRates : currencyRateEntries(exchangeRates),
    nextId: Math.max(state.nextId ?? 100, categoryIdCursor)
  };
}

async function ensureState(): Promise<LocalData> {
  const state = await readRawState();
  if (state) {
    return normalizeState(state);
  }
  const empty = createEmptyData();
  await writeRawState(empty);
  return empty;
}

async function mutateState<T>(mutator: (state: LocalData) => T): Promise<T> {
  const state = await ensureState();
  const result = mutator(state);
  await writeRawState(state);
  return result;
}

function nextId(state: LocalData) {
  state.nextId += 1;
  return state.nextId;
}

function displayCurrency(state: LocalData): CurrencyCode {
  return state.profile.display_currency ?? state.exchangeRates.display_currency ?? DEFAULT_CURRENCY;
}

function amountInDisplayCurrency(transaction: Transaction, state: LocalData) {
  const currentCurrency = displayCurrency(state);
  if (transaction.baseCurrency === currentCurrency && transaction.baseAmount != null) {
    return roundMoney(numberValue(transaction.baseAmount));
  }
  return roundMoney(
    convertCurrency(
      numberValue(transaction.originalAmount ?? transaction.amount),
      transaction.originalCurrency ?? transaction.currency ?? DEFAULT_CURRENCY,
      currentCurrency,
      state.exchangeRates
    )
  );
}

function transactionAmount(transaction: Transaction) {
  return Math.abs(roundMoney(numberValue(transaction.amount)));
}

function recalculateAccountBalances(state: LocalData) {
  const balances = new Map<number, number>();
  const accountHasTransactions = new Set<number>();
  const amountForAccount = (transaction: Transaction, accountId: number) => {
    const account = state.accounts.find((item) => item.id === accountId);
    const accountCurrency = account?.currency ?? transaction.currency ?? DEFAULT_CURRENCY;
    return roundMoney(
      convertCurrency(
        transactionAmount(transaction),
        transaction.originalCurrency ?? transaction.currency ?? DEFAULT_CURRENCY,
        accountCurrency,
        state.exchangeRates
      )
    );
  };
  state.transactions.forEach((transaction) => {
    if (transaction.account_id) accountHasTransactions.add(transaction.account_id);
    if (transaction.target_account_id) accountHasTransactions.add(transaction.target_account_id);
  });
  state.accounts.forEach((account) => balances.set(account.id, accountHasTransactions.has(account.id) ? 0 : roundMoney(numberValue(account.balance))));
  const countedTransfers = new Set<string>();
  const statementBalances = new Map<number, { balance: number; date: string }>();

  state.transactions.forEach((transaction) => {
    const balanceMatch = transaction.raw_description?.match(/(?:^|\|\s*)balance:([-+]?\d+(?:\.\d+)?)/);
    if (transaction.account_id && balanceMatch) {
      const balanceAfter = Number(balanceMatch[1]);
      const previous = statementBalances.get(transaction.account_id);
      const date = transaction.date || transaction.created_at;
      if (Number.isFinite(balanceAfter) && (!previous || date >= previous.date)) {
        statementBalances.set(transaction.account_id, { balance: roundMoney(balanceAfter), date });
      }
    }

    if (transaction.type === "income" && transaction.account_id) {
      const amount = amountForAccount(transaction, transaction.account_id);
      balances.set(transaction.account_id, roundMoney((balances.get(transaction.account_id) ?? 0) + amount));
      return;
    }
    if (transaction.type === "expense" && transaction.account_id) {
      const amount = amountForAccount(transaction, transaction.account_id);
      balances.set(transaction.account_id, roundMoney((balances.get(transaction.account_id) ?? 0) - amount));
      return;
    }
    if (transaction.type === "transfer") {
      const groupKey = transaction.transfer_group_id ?? String(transaction.id);
      if (countedTransfers.has(groupKey)) return;
      countedTransfers.add(groupKey);
      if (transaction.account_id) {
        const amount = amountForAccount(transaction, transaction.account_id);
        balances.set(transaction.account_id, roundMoney((balances.get(transaction.account_id) ?? 0) - amount));
      }
      if (transaction.target_account_id) {
        const amount = amountForAccount(transaction, transaction.target_account_id);
        balances.set(transaction.target_account_id, roundMoney((balances.get(transaction.target_account_id) ?? 0) + amount));
      }
    }
  });

  state.accounts = state.accounts.map((account) => ({
    ...account,
    balance: statementBalances.get(account.id)?.balance ?? balances.get(account.id) ?? 0,
    updated_at: nowIso()
  }));
}

function rubToDisplayCurrency(value: number, state: LocalData) {
  return roundMoney(convertCurrency(value, "RUB", displayCurrency(state), state.exchangeRates));
}

function usdToDisplayCurrency(value: number, state: LocalData) {
  return roundMoney(convertCurrency(value, "USD", displayCurrency(state), state.exchangeRates));
}

function enrichAssetBalance(balance: AssetBalance, state: LocalData): AssetBalance {
  return {
    ...balance,
    value_usd: roundMoney(numberValue(balance.value_usd)),
    value_display: usdToDisplayCurrency(numberValue(balance.value_usd), state),
    display_currency: displayCurrency(state)
  };
}

function withCategory(transaction: Transaction, categories: Category[], state: LocalData): Transaction {
  const normalized = normalizeTransaction(transaction);
  const currentCurrency = displayCurrency(state);
  return {
    ...normalized,
    converted_amount: amountInDisplayCurrency(normalized, state),
    display_currency: currentCurrency,
    category: normalized.category_id
      ? categories.find((category) => category.id === normalized.category_id) ?? null
      : null
  };
}

function monthBounds() {
  const today = new Date();
  return {
    today,
    start: new Date(today.getFullYear(), today.getMonth(), 1),
    end: new Date(today.getFullYear(), today.getMonth() + 1, 1)
  };
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function inRange(dateString: string, start: Date, end: Date) {
  const date = new Date(dateString);
  return date >= start && date < end;
}

function categoryAmounts(
  transactions: Transaction[],
  categories: Category[],
  type: TransactionType,
  state: LocalData
): CategoryAmount[] {
  const currency = displayCurrency(state);
  const totals = new Map<string, CategoryAmount>();
  transactions
    .filter((transaction) => transaction.type === type)
    .forEach((transaction) => {
      const category = categories.find((item) => item.id === transaction.category_id);
      const key = String(transaction.category_id ?? "none");
      const existing =
        totals.get(key) ??
        ({
          category_id: transaction.category_id ?? null,
          category_name: category?.name ?? "__uncategorized__",
          color: category ? categoryDisplayColor(category) : "#71717a",
          amount: 0,
          currency
        } satisfies CategoryAmount);
      existing.amount = roundMoney(numberValue(existing.amount) + amountInDisplayCurrency(transaction, state));
      totals.set(key, existing);
    });
  return Array.from(totals.values()).sort((a, b) => numberValue(b.amount) - numberValue(a.amount));
}

function dailyExpenses(transactions: Transaction[], start: Date, today: Date, state: LocalData): DailyExpensePoint[] {
  const points: DailyExpensePoint[] = [];
  const cursor = new Date(start);
  const currency = displayCurrency(state);
  while (cursor <= today) {
    const day = dateKey(cursor);
    const amount = transactions
      .filter((transaction) => transaction.type === "expense" && transaction.date.slice(0, 10) === day)
      .reduce((sum, transaction) => sum + amountInDisplayCurrency(transaction, state), 0);
    points.push({ date: day, amount: roundMoney(amount), currency });
    cursor.setDate(cursor.getDate() + 1);
  }
  return points;
}

function expensePoints(transactions: Transaction[], state: LocalData): DailyExpensePoint[] {
  const currency = displayCurrency(state);
  const grouped = new Map<string, number>();
  transactions
    .filter((transaction) => transaction.type === "expense")
    .forEach((transaction) => {
      const day = transaction.date.slice(0, 10);
      grouped.set(day, roundMoney((grouped.get(day) ?? 0) + amountInDisplayCurrency(transaction, state)));
    });
  return Array.from(grouped.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, amount]) => ({ date, amount, currency }));
}

function monthlyCashflow(transactions: Transaction[], state: LocalData): MonthlyCashflowPoint[] {
  const result: MonthlyCashflowPoint[] = [];
  const now = new Date();
  const currency = displayCurrency(state);
  for (let index = 5; index >= 0; index -= 1) {
    const month = new Date(now.getFullYear(), now.getMonth() - index, 1);
    const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const items = transactions.filter((transaction) => inRange(transaction.date, month, next));
    result.push({
      month: month.toLocaleDateString("ru-RU", { month: "short", year: "numeric" }),
      income: roundMoney(
        items
          .filter((item) => item.type === "income")
          .reduce((sum, item) => sum + amountInDisplayCurrency(item, state), 0)
      ),
      expense: roundMoney(
        items
          .filter((item) => item.type === "expense")
          .reduce((sum, item) => sum + amountInDisplayCurrency(item, state), 0)
      ),
      transfers: roundMoney(
        items
          .filter((item) => item.type === "transfer")
          .reduce((sum, item) => sum + amountInDisplayCurrency(item, state), 0)
      ),
      currency
    });
  }
  return result;
}

function monthlySubscriptionAmount(subscription: Subscription) {
  const amount = numberValue(subscription.amount);
  if (!subscription.is_active) return 0;
  if (subscription.billing_period === "weekly") return amount * 4.33;
  if (subscription.billing_period === "yearly") return amount / 12;
  return amount;
}

function transactionCashTotal(transactions: Transaction[], state: LocalData) {
  return roundMoney(
    transactions.reduce((sum, transaction) => {
      const amount = amountInDisplayCurrency(transaction, state);
      if (transaction.type === "transfer") return sum;
      return transaction.type === "income" ? sum + amount : sum - amount;
    }, 0)
  );
}

function accountCashTotal(state: LocalData) {
  const eligible = state.accounts.filter((account) => account.is_active && ["bank", "cash", "manual"].includes(account.type));
  if (!eligible.length) return transactionCashTotal(state.transactions, state);
  return roundMoney(
    eligible.reduce(
      (sum, account) =>
        sum + convertCurrency(numberValue(account.balance), account.currency, displayCurrency(state), state.exchangeRates),
      0
    )
  );
}

function monthExpense(transactions: Transaction[], state: LocalData, monthOffset: number) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + monthOffset + 1, 1);
  return roundMoney(
    transactions
      .filter((transaction) => transaction.type === "expense" && inRange(transaction.date, start, end))
      .reduce((sum, transaction) => sum + amountInDisplayCurrency(transaction, state), 0)
  );
}

function latestAssetUpdate(wallets: CryptoWallet[], exchanges: ExchangeAccount[]) {
  const timestamps = [...wallets, ...exchanges]
    .map((item) => item.last_updated_at)
    .filter((value): value is string => Boolean(value));
  if (!timestamps.length) return null;
  return timestamps.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
}

function allAssetBalances(state: LocalData) {
  return [
    ...state.cryptoWallets.flatMap((wallet) =>
      wallet.balances.map((balance) => enrichAssetBalance({ ...balance, source_name: wallet.label }, state))
    ),
    ...state.exchangeAccounts.flatMap((account) =>
      account.balances.map((balance) => enrichAssetBalance({ ...balance, source_name: account.label }, state))
    )
  ];
}

function buildInsights(input: {
  totalNetWorth: number;
  walletCryptoTotal: number;
  exchangeCryptoTotal: number;
  cryptoTotal: number;
  currentMonthExpense: number;
  previousMonthExpense: number;
  subscriptionsMonthlyTotal: number;
  debtLiabilityTotal: number;
  balances: AssetBalance[];
  lastUpdatedAt: string | null;
  hasTrackedAccounts: boolean;
}): FinancialInsight[] {
  const created = nowIso();
  const insights: FinancialInsight[] = [];
  const cryptoShare = input.totalNetWorth > 0 ? Math.round((input.cryptoTotal / input.totalNetWorth) * 100) : 0;

  if (cryptoShare > 0) {
    insights.push({ id: "crypto-share", code: "cryptoShare", tone: "info", percent: cryptoShare, created_at: created });
  }
  if (input.cryptoTotal > 0 && input.exchangeCryptoTotal > input.walletCryptoTotal) {
    insights.push({ id: "exchange-heavy", code: "exchangeHeavy", tone: "warning", created_at: created });
  } else if (input.cryptoTotal > 0 && input.walletCryptoTotal > input.exchangeCryptoTotal) {
    insights.push({ id: "wallet-heavy", code: "walletHeavy", tone: "info", created_at: created });
  }
  if (input.previousMonthExpense > 0 && input.currentMonthExpense > input.previousMonthExpense) {
    insights.push({
      id: "expenses-growth",
      code: "expensesGrowth",
      tone: "warning",
      percent: Math.round(((input.currentMonthExpense - input.previousMonthExpense) / input.previousMonthExpense) * 100),
      created_at: created
    });
  }
  if (input.subscriptionsMonthlyTotal > 0) {
    insights.push({
      id: "subscriptions-burn",
      code: "subscriptionsBurn",
      tone: "info",
      value: input.subscriptionsMonthlyTotal,
      created_at: created
    });
  }

  const byAsset = input.balances.reduce<Record<string, number>>((acc, balance) => {
    acc[balance.asset_symbol] = (acc[balance.asset_symbol] ?? 0) + numberValue(balance.value_display);
    return acc;
  }, {});
  const topAsset = Object.entries(byAsset).sort((a, b) => b[1] - a[1])[0];
  if (topAsset && input.cryptoTotal > 0 && topAsset[1] / input.cryptoTotal > 0.5) {
    insights.push({
      id: "asset-concentration",
      code: "assetConcentration",
      tone: "warning",
      asset_symbol: topAsset[0],
      percent: Math.round((topAsset[1] / input.cryptoTotal) * 100),
      created_at: created
    });
  }

  const stale =
    input.hasTrackedAccounts &&
    (!input.lastUpdatedAt || Date.now() - new Date(input.lastUpdatedAt).getTime() > 24 * 60 * 60 * 1000);
  if (stale) {
    insights.push({
      id: "stale-balances",
      code: "staleBalances",
      tone: "warning",
      updated_at: input.lastUpdatedAt,
      created_at: created
    });
  }
  if (input.debtLiabilityTotal > 0) {
    insights.push({
      id: "debt-drag",
      code: "debtDrag",
      tone: "warning",
      value: input.debtLiabilityTotal,
      created_at: created
    });
  }

  return insights;
}

function netWorthSummary(state: LocalData): NetWorthSummary {
  const currency = displayCurrency(state);
  const balances = allAssetBalances(state);
  recalculateAccountBalances(state);
  const cashTotal = accountCashTotal(state);
  const goalsSavedTotal = roundMoney(
    state.goals.reduce(
      (sum, goal) =>
        sum +
        convertCurrency(
          numberValue(goal.current_amount),
          goal.currency ?? DEFAULT_CURRENCY,
          displayCurrency(state),
          state.exchangeRates
        ),
      0
    )
  );
  const walletCryptoTotal = roundMoney(
    balances
      .filter((balance) => balance.source_type === "wallet")
      .reduce((sum, balance) => sum + numberValue(balance.value_display), 0)
  );
  const exchangeCryptoTotal = roundMoney(
    balances
      .filter((balance) => balance.source_type === "exchange")
      .reduce((sum, balance) => sum + numberValue(balance.value_display), 0)
  );
  const cryptoTotal = roundMoney(walletCryptoTotal + exchangeCryptoTotal);
  const debtAssetTotal = roundMoney(
    state.debts
      .filter((debt) => debt.status === "active" && debt.type === "owes_me")
      .reduce(
        (sum, debt) =>
          sum +
          convertCurrency(numberValue(debt.amount), debt.currency ?? DEFAULT_CURRENCY, displayCurrency(state), state.exchangeRates),
        0
      )
  );
  const debtLiabilityTotal = roundMoney(
    state.debts
      .filter((debt) => debt.status === "active" && debt.type === "i_owe")
      .reduce(
        (sum, debt) =>
          sum +
          convertCurrency(numberValue(debt.amount), debt.currency ?? DEFAULT_CURRENCY, displayCurrency(state), state.exchangeRates),
        0
      )
  );
  const debtsTotal = roundMoney(debtAssetTotal - debtLiabilityTotal);
  const subscriptionsMonthlyTotal = roundMoney(
    state.subscriptions.reduce(
      (sum, subscription) =>
        sum +
        convertCurrency(
          monthlySubscriptionAmount(subscription),
          subscription.currency ?? DEFAULT_CURRENCY,
          displayCurrency(state),
          state.exchangeRates
        ),
      0
    )
  );
  const fiatTotal = roundMoney(cashTotal + goalsSavedTotal);
  const totalNetWorth = roundMoney(fiatTotal + cryptoTotal + debtsTotal);
  const lastUpdatedAt = latestAssetUpdate(state.cryptoWallets, state.exchangeAccounts);
  const currentExpense = monthExpense(state.transactions, state, 0);
  const previousExpense = monthExpense(state.transactions, state, -1);

  return {
    display_currency: currency,
    total_net_worth: totalNetWorth,
    cash_total: cashTotal,
    fiat_total: fiatTotal,
    goals_saved_total: goalsSavedTotal,
    debts_total: debtsTotal,
    debt_liability_total: debtLiabilityTotal,
    subscriptions_monthly_total: subscriptionsMonthlyTotal,
    wallet_crypto_total: walletCryptoTotal,
    exchange_crypto_total: exchangeCryptoTotal,
    crypto_total: cryptoTotal,
    last_updated_at: lastUpdatedAt,
    balances,
    breakdown: [
      { key: "cash", amount: cashTotal, color: "#737373", kind: cashTotal >= 0 ? "asset" : "liability" },
      { key: "goals", amount: goalsSavedTotal, color: "#22c55e", kind: "asset" },
      { key: "wallet_crypto", amount: walletCryptoTotal, color: "#a3a3a3", kind: "asset" },
      { key: "exchange_crypto", amount: exchangeCryptoTotal, color: "#525252", kind: "asset" },
      { key: "debts", amount: debtsTotal, color: debtsTotal >= 0 ? "#14b8a6" : "#f43f5e", kind: debtsTotal >= 0 ? "asset" : "liability" },
      { key: "subscriptions", amount: -subscriptionsMonthlyTotal, color: "#f59e0b", kind: "outflow" }
    ],
    insights: buildInsights({
      totalNetWorth,
      walletCryptoTotal,
      exchangeCryptoTotal,
      cryptoTotal,
      currentMonthExpense: currentExpense,
      previousMonthExpense: previousExpense,
      subscriptionsMonthlyTotal,
      debtLiabilityTotal,
      balances,
      lastUpdatedAt,
      hasTrackedAccounts: Boolean(state.cryptoWallets.length || state.exchangeAccounts.length)
    })
  };
}

export const storage = {
  async getState() {
    return ensureState();
  },
  async resetLocalData() {
    const empty = createEmptyData();
    await resetStoredState(empty);
    return empty;
  },
  async exportJson() {
    return JSON.stringify(await ensureState(), null, 2);
  },
  async importJson(json: string) {
    const parsed = normalizeState(JSON.parse(json) as LocalData);
    await writeRawState(parsed);
    return parsed;
  },
  currency: {
    async getSettings() {
      const state = await ensureState();
      return {
        displayCurrency: displayCurrency(state),
        exchangeRates: state.exchangeRates,
        currencyRates: state.currencyRates
      };
    },
    async setDisplayCurrency(currency: CurrencyCode) {
      return mutateState((state) => {
        state.profile.display_currency = currency;
        state.exchangeRates = normalizeExchangeRates(state.exchangeRates, currency);
        state.currencyRates = currencyRateEntries(state.exchangeRates);
        return {
          displayCurrency: currency,
          exchangeRates: state.exchangeRates
        };
      });
    },
    async refreshRates() {
      const rates = await fetchCbrRates();
      return mutateState((state) => {
        const currency = displayCurrency(state);
        state.exchangeRates = normalizeExchangeRates(rates, currency);
        state.currencyRates = currencyRateEntries(state.exchangeRates);
        return {
          displayCurrency: currency,
          exchangeRates: state.exchangeRates
        };
      });
    }
  },
  profile: {
    async get() {
      return (await ensureState()).profile;
    },
    async update(profile: Partial<Pick<User, "email" | "username" | "display_currency">>) {
      return mutateState((state) => {
        state.profile = {
          ...state.profile,
          ...profile
        };
        if (profile.display_currency) {
          state.exchangeRates = normalizeExchangeRates(state.exchangeRates, profile.display_currency);
        }
        return state.profile;
      });
    }
  },
  accounts: {
    async list(includeArchived = false) {
      const state = await ensureState();
      recalculateAccountBalances(state);
      return includeArchived ? state.accounts : state.accounts.filter((account) => account.is_active);
    },
    async create(body: {
      name: string;
      type: Account["type"];
      institution?: string | null;
      currency: CurrencyCode;
      balance?: number;
      is_active?: boolean;
    }) {
      return mutateState((state) => {
        const created = nowIso();
        const account: Account = {
          id: nextId(state),
          name: body.name,
          type: body.type,
          institution: body.institution ?? null,
          currency: body.currency,
          balance: roundMoney(body.balance ?? 0),
          is_active: body.is_active ?? true,
          created_at: created,
          updated_at: created
        };
        state.accounts.unshift(account);
        return account;
      });
    },
    async update(id: number, body: Partial<Account>) {
      return mutateState((state) => {
        const index = state.accounts.findIndex((account) => account.id === id);
        if (index === -1) throw new Error("Account not found");
        state.accounts[index] = { ...state.accounts[index], ...body, updated_at: nowIso() };
        return state.accounts[index];
      });
    },
    async archive(id: number) {
      return this.update(id, { is_active: false });
    }
  },
  assets: {
    async summary() {
      return netWorthSummary(await ensureState());
    },
    wallets: {
      async list() {
        const state = await ensureState();
        return state.cryptoWallets.map((wallet) => ({
          ...wallet,
          balances: wallet.balances.map((balance) => enrichAssetBalance(balance, state))
        }));
      },
      async create(body: { label: string; address: string; networks: CryptoNetwork[] }) {
        return mutateState((state) => {
          const wallet: CryptoWallet = {
            id: nextId(state),
            user_id: state.profile.id,
            label: body.label,
            address: body.address,
            networks: body.networks.filter((network) => supportedWalletNetworks.includes(network)),
            balances: [],
            last_updated_at: null,
            created_at: nowIso()
          };
          if (!wallet.networks.length) wallet.networks = ["ethereum"];
          state.cryptoWallets.unshift(wallet);
          return wallet;
        });
      },
      async update(id: number, body: Partial<Pick<CryptoWallet, "label" | "address" | "networks">>) {
        return mutateState((state) => {
          const index = state.cryptoWallets.findIndex((wallet) => wallet.id === id);
          if (index === -1) throw new Error("Wallet not found");
          state.cryptoWallets[index] = {
            ...state.cryptoWallets[index],
            ...body,
            networks: body.networks?.filter((network) => supportedWalletNetworks.includes(network)) ?? state.cryptoWallets[index].networks
          };
          return state.cryptoWallets[index];
        });
      },
      async delete(id: number) {
        await mutateState((state) => {
          state.cryptoWallets = state.cryptoWallets.filter((wallet) => wallet.id !== id);
        });
      },
      async refresh(id: number) {
        const state = await ensureState();
        const index = state.cryptoWallets.findIndex((wallet) => wallet.id === id);
        if (index === -1) throw new Error("Wallet not found");
        const wallet = state.cryptoWallets[index];
        try {
          const balances = await walletBalanceProvider.getBalances({
            walletId: wallet.id,
            label: wallet.label,
            address: wallet.address,
            networks: wallet.networks,
            displayCurrency: displayCurrency(state)
          });
          state.cryptoWallets[index] = {
            ...wallet,
            balances: balances.map((balance) => enrichAssetBalance(balance, state)),
            last_updated_at: nowIso()
          };
        } catch {
          state.cryptoWallets[index] = {
            ...wallet,
            balances: wallet.balances.map((balance) => enrichAssetBalance(balance, state))
          };
        }
        await writeRawState(state);
        return state.cryptoWallets[index];
      },
      async refreshAll() {
        const state = await ensureState();
        const updated = await Promise.all(
          state.cryptoWallets.map(async (wallet) => {
            try {
              return {
                wallet,
                balances: await walletBalanceProvider.getBalances({
                  walletId: wallet.id,
                  label: wallet.label,
                  address: wallet.address,
                  networks: wallet.networks,
                  displayCurrency: displayCurrency(state)
                }),
                refreshedAt: nowIso()
              };
            } catch {
              return { wallet, balances: null, refreshedAt: null };
            }
          })
        );
        state.cryptoWallets = state.cryptoWallets.map((wallet) => {
          const result = updated.find((item) => item.wallet.id === wallet.id);
          if (!result || !result.balances) {
            return {
              ...wallet,
              balances: wallet.balances.map((balance) => enrichAssetBalance(balance, state))
            };
          }
          return {
            ...wallet,
            balances: result.balances.map((balance) => enrichAssetBalance(balance, state)),
            last_updated_at: result.refreshedAt
          };
        });
        await writeRawState(state);
        return state.cryptoWallets;
      }
    },
    exchanges: {
      async list() {
        const state = await ensureState();
        return state.exchangeAccounts.map((account) => ({
          ...account,
          balances: account.balances.map((balance) => enrichAssetBalance(balance, state))
        }));
      },
      async create(body: {
        provider: ExchangeProvider;
        environment: ExchangeEnvironment;
        label: string;
        api_key: string;
        api_secret: string;
        api_key_hint: string;
        read_only_confirmed: boolean;
      }) {
        return mutateState((state) => {
          const apiKey = body.api_key.trim();
          const account: ExchangeAccount = {
            id: nextId(state),
            user_id: state.profile.id,
            provider: body.provider,
            environment: body.environment,
            label: body.label,
            api_key: apiKey,
            api_secret: body.api_secret.trim(),
            api_key_hint: body.api_key_hint || maskApiKey(apiKey),
            read_only_confirmed: body.read_only_confirmed,
            balance_source: "cached",
            last_error: null,
            balances: [],
            last_updated_at: null,
            created_at: nowIso()
          };
          state.exchangeAccounts.unshift(account);
          return account;
        });
      },
      async update(
        id: number,
        body: Partial<
          Pick<
            ExchangeAccount,
            "provider" | "environment" | "label" | "api_key" | "api_secret" | "api_key_hint" | "read_only_confirmed"
          >
        >
      ) {
        return mutateState((state) => {
          const index = state.exchangeAccounts.findIndex((account) => account.id === id);
          if (index === -1) throw new Error("Exchange account not found");
          const nextAccount = { ...state.exchangeAccounts[index], ...body };
          if (body.api_key) {
            nextAccount.api_key = body.api_key.trim();
            nextAccount.api_key_hint = body.api_key_hint || maskApiKey(nextAccount.api_key);
          }
          if (body.api_secret) {
            nextAccount.api_secret = body.api_secret.trim();
          }
          state.exchangeAccounts[index] = nextAccount;
          return state.exchangeAccounts[index];
        });
      },
      async delete(id: number) {
        await mutateState((state) => {
          state.exchangeAccounts = state.exchangeAccounts.filter((account) => account.id !== id);
        });
      },
      async refresh(id: number) {
        const state = await ensureState();
        const index = state.exchangeAccounts.findIndex((account) => account.id === id);
        if (index === -1) throw new Error("Exchange account not found");
        const account = state.exchangeAccounts[index];
        try {
          const result = await exchangeBalanceProvider.getBalances({
            accountId: account.id,
            provider: account.provider,
            environment: account.environment,
            label: account.label,
            apiKey: account.api_key,
            apiSecret: account.api_secret,
            apiKeyHint: account.api_key_hint,
            displayCurrency: displayCurrency(state)
          });
          state.exchangeAccounts[index] = {
            ...account,
            balances: result.balances.map((balance) => enrichAssetBalance(balance, state)),
            balance_source: result.source,
            last_error: result.error ?? null,
            last_updated_at: nowIso()
          };
        } catch (error) {
          state.exchangeAccounts[index] = {
            ...account,
            balances: account.balances.map((balance) => enrichAssetBalance(balance, state)),
            balance_source: "cached",
            last_error: errorMessage(error, "Exchange refresh failed")
          };
        }
        await writeRawState(state);
        return state.exchangeAccounts[index];
      },
      async refreshAll() {
        const state = await ensureState();
        const updated = await Promise.all(
          state.exchangeAccounts.map(async (account) => {
            try {
              return {
                account,
                result: await exchangeBalanceProvider.getBalances({
                  accountId: account.id,
                  provider: account.provider,
                  environment: account.environment,
                  label: account.label,
                  apiKey: account.api_key,
                  apiSecret: account.api_secret,
                  apiKeyHint: account.api_key_hint,
                  displayCurrency: displayCurrency(state)
                }),
                error: null
              };
            } catch (error) {
              return {
                account,
                result: null,
                error: errorMessage(error, "Exchange refresh failed")
              };
            }
          })
        );
        state.exchangeAccounts = state.exchangeAccounts.map((account) => {
          const result = updated.find((item) => item.account.id === account.id);
          if (!result) return account;
          if (!result.result) {
            return {
              ...account,
              balances: account.balances.map((balance) => enrichAssetBalance(balance, state)),
              balance_source: "cached",
              last_error: result.error
            };
          }
          return {
            ...account,
            balances: result.result.balances.map((balance) => enrichAssetBalance(balance, state)),
            balance_source: result.result.source,
            last_error: result.result.error ?? null,
            last_updated_at: nowIso()
          };
        });
        await writeRawState(state);
        return state.exchangeAccounts;
      }
    },
    async refreshAll() {
      await this.wallets.refreshAll();
      await this.exchanges.refreshAll();
      return this.summary();
    }
  },
  dashboard: {
    async summary(): Promise<DashboardSummary> {
      const state = await ensureState();
      const income = roundMoney(
        state.transactions
          .filter((transaction) => transaction.type === "income")
          .reduce((sum, item) => sum + amountInDisplayCurrency(item, state), 0)
      );
      const expense = roundMoney(
        state.transactions
          .filter((transaction) => transaction.type === "expense")
          .reduce((sum, item) => sum + amountInDisplayCurrency(item, state), 0)
      );
      const transfers = roundMoney(
        state.transactions
          .filter((transaction) => transaction.type === "transfer")
          .reduce((sum, item) => sum + amountInDisplayCurrency(item, state), 0)
      );
      const now = new Date();
      const week = new Date();
      week.setDate(week.getDate() + 7);
      const monthAhead = new Date();
      monthAhead.setDate(monthAhead.getDate() + 30);
      const activeTasks = state.tasks.filter((task) => !["done", "cancelled"].includes(task.status));
      const currency = displayCurrency(state);
      return {
        display_currency: currency,
        exchange_rate_date: state.exchangeRates.date,
        total_income_current_month: income,
        total_expense_current_month: expense,
        balance_current_month: roundMoney(income - expense),
        total_transfers_current_month: transfers,
        total_net_worth: netWorthSummary(state).total_net_worth,
        expense_by_category: categoryAmounts(state.transactions, state.categories, "expense", state),
        income_by_category: categoryAmounts(state.transactions, state.categories, "income", state),
        upcoming_tasks: activeTasks
          .filter((task) => task.due_date && new Date(task.due_date) >= now && new Date(task.due_date) <= week)
          .slice(0, 8),
        overdue_tasks: activeTasks.filter((task) => task.due_date && new Date(task.due_date) < now).slice(0, 8),
        active_goals: state.goals.filter((goal) => numberValue(goal.current_amount) < numberValue(goal.target_amount)).slice(0, 6),
        active_debts: state.debts.filter((debt) => debt.status === "active").slice(0, 8),
        upcoming_subscriptions: state.subscriptions
          .filter((subscription) => subscription.is_active && new Date(subscription.next_payment_date) <= monthAhead)
          .slice(0, 8),
        daily_expenses_chart: expensePoints(state.transactions, state),
        monthly_cashflow_chart: monthlyCashflow(state.transactions, state)
      };
    }
  },
  tasks: {
    async list(filters?: { status?: TaskStatus | "all"; priority?: TaskPriority | "all" }) {
      const state = await ensureState();
      let tasks = [...state.tasks];
      if (filters?.status && filters.status !== "all") tasks = tasks.filter((task) => task.status === filters.status);
      if (filters?.priority && filters.priority !== "all") tasks = tasks.filter((task) => task.priority === filters.priority);
      return tasks;
    },
    async create(body: Partial<Task>) {
      return mutateState((state) => {
        const task: Task = {
          id: nextId(state),
          user_id: state.profile.id,
          title: body.title ?? "Untitled task",
          description: body.description ?? null,
          status: body.status ?? "todo",
          priority: body.priority ?? "medium",
          due_date: body.due_date ?? null,
          created_at: nowIso(),
          updated_at: nowIso()
        };
        state.tasks.unshift(task);
        return task;
      });
    },
    async update(id: number, body: Partial<Task>) {
      return mutateState((state) => {
        const index = state.tasks.findIndex((task) => task.id === id);
        if (index === -1) throw new Error("Task not found");
        state.tasks[index] = { ...state.tasks[index], ...body, updated_at: nowIso() };
        return state.tasks[index];
      });
    },
    async delete(id: number) {
      await mutateState((state) => {
        state.tasks = state.tasks.filter((task) => task.id !== id);
      });
    }
  },
  categories: {
    async list(type?: Category["type"] | "all") {
      const state = await ensureState();
      return type && type !== "all" ? state.categories.filter((category) => category.type === type) : state.categories;
    },
    async create(body: Pick<Category, "name" | "type" | "color" | "icon">) {
      return mutateState((state) => {
        const category: Category = { id: nextId(state), user_id: state.profile.id, ...body };
        state.categories.push(category);
        return category;
      });
    },
    async update(id: number, body: Partial<Category>) {
      return mutateState((state) => {
        const index = state.categories.findIndex((category) => category.id === id);
        if (index === -1) throw new Error("Category not found");
        state.categories[index] = { ...state.categories[index], ...body };
        return state.categories[index];
      });
    },
    async delete(id: number) {
      await mutateState((state) => {
        state.categories = state.categories.filter((category) => category.id !== id);
        state.transactions = state.transactions.map((transaction) =>
          transaction.category_id === id ? { ...transaction, category_id: null, category: null } : transaction
        );
      });
    },
    async merge(sourceIds: number[], targetId: number) {
      return mutateState((state) => {
        const sourceSet = new Set(sourceIds.filter((id) => id !== targetId));
        if (!sourceSet.size) return state.categories.find((category) => category.id === targetId) ?? null;
        const target = state.categories.find((category) => category.id === targetId);
        if (!target) throw new Error("Target category not found");
        state.transactions = state.transactions.map((transaction) =>
          transaction.category_id && sourceSet.has(transaction.category_id)
            ? normalizeTransaction({ ...transaction, category_id: targetId, updated_at: nowIso() })
            : transaction
        );
        state.categories = state.categories.filter((category) => !sourceSet.has(category.id));
        return target;
      });
    }
  },
  transactions: {
    async list(type?: TransactionType | "all") {
      const state = await ensureState();
      return state.transactions
        .map((transaction) => withCategory(transaction, state.categories, state))
        .filter((transaction) => !type || type === "all" || transaction.type === type);
    },
    async create(body: {
      type: TransactionType;
      amount: number;
      currency?: CurrencyCode;
      account_id?: number | null;
      target_account_id?: number | null;
      category_id?: number | null;
      title: string;
      description?: string | null;
      date: string;
    }) {
      return mutateState((state) => {
        const originalCurrency = body.currency ?? displayCurrency(state);
        const baseCurrency = displayCurrency(state);
        const quote = getConversionQuote(originalCurrency, baseCurrency, state.exchangeRates);
        const originalAmount = transactionAmount({ amount: body.amount } as Transaction);
        const transaction: Transaction = {
          id: nextId(state),
          user_id: state.profile.id,
          type: body.type,
          kind: body.type,
          account_id: body.account_id ?? state.accounts.find((account) => account.is_active)?.id ?? null,
          target_account_id: body.type === "transfer" ? body.target_account_id ?? null : null,
          amount: originalAmount,
          currency: originalCurrency,
          originalAmount,
          originalCurrency,
          baseAmount: roundMoney(originalAmount * quote.rate),
          baseCurrency,
          exchangeRate: quote.rate,
          exchangeRateDate: quote.date,
          exchangeRateSource: quote.source,
          category_id: body.type === "transfer" ? null : body.category_id ?? null,
          title: body.title,
          description: body.description ?? null,
          date: body.date,
          source: "manual",
          external_id: null,
          transfer_group_id: body.type === "transfer" ? `transfer-${Date.now()}-${state.nextId}` : null,
          linked_transaction_id: null,
          raw_description: body.description ?? body.title,
          created_at: nowIso(),
          updated_at: nowIso()
        };
        state.transactions.unshift(transaction);
        recalculateAccountBalances(state);
        return withCategory(transaction, state.categories, state);
      });
    },
    async update(id: number, body: Partial<Transaction>) {
      return mutateState((state) => {
        const index = state.transactions.findIndex((transaction) => transaction.id === id);
        if (index === -1) throw new Error("Transaction not found");
        const rawBody = { ...body };
        delete rawBody.category;
        delete rawBody.converted_amount;
        delete rawBody.display_currency;
        const merged = { ...state.transactions[index], ...rawBody };
        if (rawBody.amount != null || rawBody.currency != null) {
          const originalCurrency = rawBody.currency ?? merged.currency ?? displayCurrency(state);
          const originalAmount = transactionAmount({ amount: rawBody.amount ?? merged.amount } as Transaction);
          const baseCurrency = displayCurrency(state);
          const quote = getConversionQuote(originalCurrency, baseCurrency, state.exchangeRates);
          merged.amount = originalAmount;
          merged.currency = originalCurrency;
          merged.originalAmount = originalAmount;
          merged.originalCurrency = originalCurrency;
          merged.baseAmount = roundMoney(originalAmount * quote.rate);
          merged.baseCurrency = baseCurrency;
          merged.exchangeRate = quote.rate;
          merged.exchangeRateDate = quote.date;
          merged.exchangeRateSource = quote.source;
        }
        if (rawBody.type) {
          merged.kind = rawBody.type;
          if (rawBody.type === "transfer") {
            merged.category_id = null;
          } else {
            merged.target_account_id = null;
            merged.transfer_group_id = null;
            merged.linked_transaction_id = null;
          }
        }
        state.transactions[index] = normalizeTransaction({ ...merged, updated_at: nowIso() });
        recalculateAccountBalances(state);
        return withCategory(state.transactions[index], state.categories, state);
      });
    },
    async delete(id: number) {
      await mutateState((state) => {
        state.transactions = state.transactions.filter((transaction) => transaction.id !== id);
        recalculateAccountBalances(state);
      });
    }
  },
  bankImports: {
    async history() {
      return (await ensureState()).bankImports;
    },
    async hasFileHash(fileHash: string) {
      const state = await ensureState();
      return state.bankImports.some((item) => item.file_hash === fileHash);
    },
    async commit(input: CommitBankImportInput): Promise<CommitBankImportResult> {
      return mutateState((state) => {
        const created = nowIso();
        const importRecord: BankImport = {
          id: nextId(state),
          bank_name: input.bankName,
          account_id: input.accountId,
          file_name: input.fileName,
          file_hash: input.fileHash,
          imported_count: 0,
          skipped_duplicates_count: 0,
          detected_transfers_count: 0,
          errors_count: 0,
          created_at: created
        };
        const bankRows: BankTransaction[] = [];
        const categoryKey = (name: string, type: TransactionType) => `${type}:${name.trim().toLowerCase().replace(/ё/g, "е")}`;
        const categoryIds = new Map(
          state.categories.map((category) => [categoryKey(category.name, category.type), category.id])
        );
        const ensureImportCategory = (name: string, type: TransactionType) => {
          if (type === "transfer") return null;
          const cleanName = name.trim() || "Без категории";
          const key = categoryKey(cleanName, type);
          const existingId = categoryIds.get(key);
          if (existingId) return existingId;
          const now = nowIso();
          const category: Category = {
            id: nextId(state),
            user_id: state.profile.id,
            name: cleanName,
            type,
            color: categoryDisplayColor({ name: cleanName, type, color: "" }),
            icon: "wallet",
            created_at: now,
            updated_at: now
          };
          state.categories.push(category);
          categoryIds.set(key, category.id);
          return category.id;
        };

        input.rows.forEach((row) => {
          let transactionId: number | null = null;
          let status: BankTransaction["status"] = "pending";
          let errorMessage: string | null = null;

          if (row.status === "duplicate") {
            importRecord.skipped_duplicates_count += 1;
            status = "duplicate";
          } else if (row.status === "error" || !row.date) {
            importRecord.errors_count += 1;
            status = "error";
            errorMessage = row.error ?? "Parse error";
          } else {
            const amount = Math.abs(roundMoney(row.originalAmount ?? row.amount));
            const rowBaseCurrency = row.baseCurrency ?? displayCurrency(state);
            const quote = getConversionQuote(row.currency, rowBaseCurrency, state.exchangeRates);
            const exchangeRate = numberValue(row.exchangeRate ?? quote.rate) || 1;
            const baseAmount = roundMoney(numberValue(row.baseAmount ?? amount * exchangeRate));
            const transferGroupId = row.kind === "transfer" ? `transfer-${importRecord.id}-${nextId(state)}` : null;
            const matched = row.transferMatchId
              ? state.transactions.find((transaction) => transaction.id === row.transferMatchId)
              : null;
            const rowAccountId = row.kind === "transfer" ? row.accountId ?? null : row.accountId ?? input.accountId;
            const importedCategoryName = row.categoryName?.trim() || "Без категории";
            const importedDescription = row.description?.trim() || null;
            const importedTitle = importedCategoryName || importedDescription || input.bankName;
            const categoryId = row.kind === "transfer" ? null : row.categoryId ?? ensureImportCategory(importedCategoryName, row.kind);
            let sourceAccountId: number | null = rowAccountId;
            let targetAccountId: number | null = null;

            if (row.kind === "transfer") {
              if (row.amount < 0) {
                sourceAccountId = rowAccountId;
                targetAccountId = row.targetAccountId ?? matched?.account_id ?? null;
              } else {
                sourceAccountId = row.targetAccountId ?? matched?.account_id ?? null;
                targetAccountId = rowAccountId;
              }
            }
            const rawMetadata = [
              row.rawDescription || row.description,
              row.mcc ? `MCC${row.mcc}` : null,
              row.operationCode ? `code:${row.operationCode}` : null,
              row.balanceAfter != null ? `balance:${row.balanceAfter}` : null,
              `fx:${row.currency}->${rowBaseCurrency}@${exchangeRate}`,
              `fxSource:${row.exchangeRateSource ?? quote.source}`,
              row.confidence != null ? `confidence:${row.confidence}` : null
            ]
              .filter(Boolean)
              .join(" | ");

            const transaction: Transaction = {
              id: nextId(state),
              user_id: state.profile.id,
              type: row.kind,
              kind: row.kind,
              account_id: sourceAccountId,
              target_account_id: row.kind === "transfer" ? targetAccountId : null,
              amount,
              currency: row.currency,
              originalAmount: amount,
              originalCurrency: row.currency,
              baseAmount,
              baseCurrency: rowBaseCurrency,
              exchangeRate,
              exchangeRateDate: row.exchangeRateDate ?? quote.date,
              exchangeRateSource: row.exchangeRateSource ?? quote.source,
              category_id: categoryId,
              title: importedTitle,
              description: importedDescription,
              date: row.date,
              source: "bank_import",
              external_id: `${input.bankName}:${input.fileHash}:${row.id}`,
              transfer_group_id: transferGroupId,
              linked_transaction_id: matched?.id ?? null,
              raw_description: rawMetadata,
              created_at: created,
              updated_at: created
            };

            if (matched && row.kind === "transfer" && transferGroupId) {
              const matchedIndex = state.transactions.findIndex((item) => item.id === matched.id);
              if (matchedIndex !== -1) {
                state.transactions[matchedIndex] = normalizeTransaction({
                  ...state.transactions[matchedIndex],
                  type: "transfer",
                  kind: "transfer",
                  amount,
                  account_id: sourceAccountId,
                  target_account_id: targetAccountId,
                  category_id: null,
                  transfer_group_id: transferGroupId,
                  linked_transaction_id: transaction.id,
                  updated_at: created
                });
              }
            }

            state.transactions.unshift(transaction);
            transactionId = transaction.id;
            importRecord.imported_count += 1;
            if (row.kind === "transfer") {
              importRecord.detected_transfers_count += 1;
              status = "transfer_detected";
            } else {
              status = "imported";
            }
          }

          bankRows.push({
            id: nextId(state),
            import_id: importRecord.id,
            account_id: row.kind === "transfer" ? row.accountId ?? null : row.accountId ?? input.accountId,
            transaction_id: transactionId,
            raw_date: row.rawDate,
            raw_amount: row.rawAmount,
            raw_currency: row.rawCurrency,
            raw_description: row.rawDescription,
            raw_operation_type: row.rawOperationType,
            parsed_date: row.date,
            parsed_amount: row.amount,
            parsed_currency: row.currency,
            parsed_kind: row.kind,
            status,
            error_message: errorMessage,
            created_at: created
          });
        });

        importRecord.errors_count += bankRows.filter((row) => row.status === "error").length - importRecord.errors_count;
        state.bankImports.unshift(importRecord);
        state.bankTransactions.unshift(...bankRows);
        recalculateAccountBalances(state);

        return {
          imported: importRecord.imported_count,
          skippedDuplicates: importRecord.skipped_duplicates_count,
          detectedTransfers: importRecord.detected_transfers_count,
          errors: importRecord.errors_count
        };
      });
    }
  },
  goals: {
    async list() {
      return (await ensureState()).goals;
    },
    async create(body: Partial<Goal>) {
      return mutateState((state) => {
        const goal: Goal = {
          id: nextId(state),
          user_id: state.profile.id,
          title: body.title ?? "Untitled goal",
          target_amount: body.target_amount ?? 1,
          current_amount: body.current_amount ?? 0,
          deadline: body.deadline ?? null,
          description: body.description ?? null,
          created_at: nowIso()
        };
        state.goals.unshift(goal);
        return goal;
      });
    },
    async update(id: number, body: Partial<Goal>) {
      return mutateState((state) => {
        const index = state.goals.findIndex((goal) => goal.id === id);
        if (index === -1) throw new Error("Goal not found");
        state.goals[index] = { ...state.goals[index], ...body };
        return state.goals[index];
      });
    },
    async delete(id: number) {
      await mutateState((state) => {
        state.goals = state.goals.filter((goal) => goal.id !== id);
      });
    }
  },
  debts: {
    async list() {
      return (await ensureState()).debts;
    },
    async create(body: {
      person_name: string;
      amount: number;
      type: DebtType;
      status?: DebtStatus;
      due_date?: string | null;
      description?: string | null;
    }) {
      return mutateState((state) => {
        const debt: Debt = {
          id: nextId(state),
          user_id: state.profile.id,
          person_name: body.person_name,
          amount: roundMoney(body.amount),
          type: body.type,
          status: body.status ?? "active",
          due_date: body.due_date ?? null,
          description: body.description ?? null,
          created_at: nowIso()
        };
        state.debts.unshift(debt);
        return debt;
      });
    },
    async update(id: number, body: Partial<Debt>) {
      return mutateState((state) => {
        const index = state.debts.findIndex((debt) => debt.id === id);
        if (index === -1) throw new Error("Debt not found");
        state.debts[index] = { ...state.debts[index], ...body };
        return state.debts[index];
      });
    },
    async delete(id: number) {
      await mutateState((state) => {
        state.debts = state.debts.filter((debt) => debt.id !== id);
      });
    }
  },
  subscriptions: {
    async list() {
      return (await ensureState()).subscriptions;
    },
    async create(body: {
      title: string;
      amount: number;
      billing_period: BillingPeriod;
      next_payment_date: string;
      category?: string | null;
      is_active?: boolean;
    }) {
      return mutateState((state) => {
        const subscription: Subscription = {
          id: nextId(state),
          user_id: state.profile.id,
          title: body.title,
          amount: roundMoney(body.amount),
          billing_period: body.billing_period,
          next_payment_date: body.next_payment_date,
          category: body.category ?? null,
          is_active: body.is_active ?? true,
          created_at: nowIso()
        };
        state.subscriptions.unshift(subscription);
        return subscription;
      });
    },
    async update(id: number, body: Partial<Subscription>) {
      return mutateState((state) => {
        const index = state.subscriptions.findIndex((subscription) => subscription.id === id);
        if (index === -1) throw new Error("Subscription not found");
        state.subscriptions[index] = { ...state.subscriptions[index], ...body };
        return state.subscriptions[index];
      });
    },
    async delete(id: number) {
      await mutateState((state) => {
        state.subscriptions = state.subscriptions.filter((subscription) => subscription.id !== id);
      });
    }
  }
};
