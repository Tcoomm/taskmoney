export type TransactionType = "income" | "expense" | "transfer";
export type CategoryType = "income" | "expense";
export type TaskStatus = "todo" | "in_progress" | "done" | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type DebtType = "i_owe" | "owes_me";
export type DebtStatus = "active" | "closed";
export type BillingPeriod = "monthly" | "yearly" | "weekly";
export type Money = string | number;
export type CurrencyCode = "RUB" | "USD" | "EUR" | "USDT" | "CNY" | "KZT" | "TRY" | "AED" | "GBP";
export type CryptoNetwork = "ethereum" | "bsc" | "polygon" | "arbitrum" | "base";
export type ExchangeProvider = "binance" | "bybit" | "okx";
export type ExchangeEnvironment = "mainnet" | "testnet";
export type ExchangeBalanceSource = "live" | "mock" | "cached";
export type AssetSourceType = "wallet" | "exchange" | "manual";
export type AccountType = "bank" | "cash" | "exchange" | "wallet" | "manual";
export type TransactionSource = "manual" | "bank_import" | "crypto" | "exchange" | "migration";
export type ExchangeRateSource = "manual" | "cached" | "cbr" | "coingecko" | "mock" | "fallback";
export type BankPreset = "tbank" | "tinkoff" | "sber" | "alfa" | "generic";
export type BankTransactionStatus = "pending" | "imported" | "duplicate" | "transfer_detected" | "error";
export type FinancialInsightTone = "info" | "warning" | "success";
export type FinancialInsightCode =
  | "cryptoShare"
  | "exchangeHeavy"
  | "walletHeavy"
  | "expensesGrowth"
  | "subscriptionsBurn"
  | "assetConcentration"
  | "staleBalances"
  | "debtDrag";

export interface CurrencyRate {
  code: CurrencyCode;
  nominal: number;
  value: number;
  name: string;
}

export interface ExchangeRates {
  base: "RUB";
  display_currency: CurrencyCode;
  date: string | null;
  updated_at: string | null;
  source: "fallback" | "cbr.ru" | "cbr-xml-daily.ru";
  rates: Record<CurrencyCode, CurrencyRate>;
}

export interface User {
  id: number;
  email: string;
  username: string;
  display_currency?: CurrencyCode;
  created_at: string;
}

export interface Task {
  id: number;
  user_id: number;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: number;
  user_id: number;
  name: string;
  type: CategoryType;
  color: string;
  icon: string;
  created_at?: string;
  updated_at?: string;
}

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  institution?: string | null;
  currency: CurrencyCode;
  balance: Money;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: number;
  user_id: number;
  type: TransactionType;
  kind?: TransactionType;
  account_id?: number | null;
  target_account_id?: number | null;
  amount: Money;
  currency: CurrencyCode;
  originalAmount?: Money;
  originalCurrency?: CurrencyCode;
  baseAmount?: Money;
  baseCurrency?: CurrencyCode;
  exchangeRate?: Money;
  exchangeRateDate?: string | null;
  exchangeRateSource?: ExchangeRateSource;
  converted_amount?: Money;
  display_currency?: CurrencyCode;
  category_id?: number | null;
  category?: Category | null;
  title: string;
  description?: string | null;
  date: string;
  source?: TransactionSource;
  external_id?: string | null;
  transfer_group_id?: string | null;
  linked_transaction_id?: number | null;
  raw_description?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface CurrencyRateEntry {
  id: number;
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  rate: Money;
  date: string | null;
  source: ExchangeRateSource;
  createdAt: string;
}

export interface Goal {
  id: number;
  user_id: number;
  title: string;
  target_amount: Money;
  current_amount: Money;
  currency?: CurrencyCode;
  deadline?: string | null;
  description?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Debt {
  id: number;
  user_id: number;
  person_name: string;
  amount: Money;
  currency?: CurrencyCode;
  type: DebtType;
  status: DebtStatus;
  due_date?: string | null;
  description?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Subscription {
  id: number;
  user_id: number;
  title: string;
  amount: Money;
  currency?: CurrencyCode;
  billing_period: BillingPeriod;
  category_id?: number | null;
  next_payment_date: string;
  category?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface AssetBalance {
  id: string;
  source_type: AssetSourceType;
  source_id: number;
  source_name: string;
  asset_symbol: string;
  asset_name: string;
  amount: Money;
  price_usd: Money;
  value_usd: Money;
  value_display: Money;
  display_currency: CurrencyCode;
  network?: CryptoNetwork | null;
  updated_at: string | null;
}

export interface CryptoWallet {
  id: number;
  user_id: number;
  label: string;
  address: string;
  networks: CryptoNetwork[];
  balances: AssetBalance[];
  last_updated_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface ExchangeAccount {
  id: number;
  user_id: number;
  provider: ExchangeProvider;
  environment: ExchangeEnvironment;
  label: string;
  api_key: string;
  api_secret: string;
  api_key_hint: string;
  read_only_confirmed: boolean;
  balance_source: ExchangeBalanceSource;
  last_error?: string | null;
  balances: AssetBalance[];
  last_updated_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface NetWorthBreakdownItem {
  key: "cash" | "goals" | "wallet_crypto" | "exchange_crypto" | "debts" | "subscriptions";
  amount: Money;
  color: string;
  kind: "asset" | "liability" | "outflow";
}

export interface FinancialInsight {
  id: string;
  code: FinancialInsightCode;
  tone: FinancialInsightTone;
  percent?: number;
  value?: Money;
  asset_symbol?: string;
  updated_at?: string | null;
  created_at: string;
}

export interface NetWorthSummary {
  display_currency: CurrencyCode;
  total_net_worth: Money;
  cash_total: Money;
  fiat_total: Money;
  goals_saved_total: Money;
  debts_total: Money;
  debt_liability_total: Money;
  subscriptions_monthly_total: Money;
  wallet_crypto_total: Money;
  exchange_crypto_total: Money;
  crypto_total: Money;
  last_updated_at: string | null;
  balances: AssetBalance[];
  breakdown: NetWorthBreakdownItem[];
  insights: FinancialInsight[];
}

export interface NetWorthSnapshot {
  id: number;
  date: string;
  total_value: Money;
  currency: CurrencyCode;
  fiat_value: Money;
  crypto_wallet_value: Money;
  exchange_value: Money;
  debts_value: Money;
  created_at: string;
}

export interface BankImport {
  id: number;
  bank_name: string;
  account_id?: number | null;
  file_name: string;
  file_hash?: string | null;
  imported_count: number;
  skipped_duplicates_count: number;
  detected_transfers_count: number;
  errors_count: number;
  created_at: string;
}

export interface BankTransaction {
  id: number;
  import_id: number;
  account_id?: number | null;
  transaction_id?: number | null;
  raw_date?: string | null;
  raw_amount?: string | null;
  raw_currency?: string | null;
  raw_description?: string | null;
  raw_operation_type?: string | null;
  parsed_date?: string | null;
  parsed_amount?: Money | null;
  parsed_currency?: CurrencyCode | null;
  parsed_kind?: TransactionType | null;
  status: BankTransactionStatus;
  error_message?: string | null;
  created_at: string;
}

export interface CategoryAmount {
  category_id: number | null;
  category_name: string;
  color: string;
  amount: Money;
  currency?: CurrencyCode;
}

export interface DailyExpensePoint {
  date: string;
  amount: Money;
  currency?: CurrencyCode;
}

export interface MonthlyCashflowPoint {
  month: string;
  income: Money;
  expense: Money;
  transfers?: Money;
  currency?: CurrencyCode;
}

export interface DashboardSummary {
  display_currency: CurrencyCode;
  exchange_rate_date: string | null;
  total_income_current_month: Money;
  total_expense_current_month: Money;
  balance_current_month: Money;
  total_transfers_current_month?: Money;
  total_net_worth?: Money;
  expense_by_category: CategoryAmount[];
  income_by_category: CategoryAmount[];
  upcoming_tasks: Task[];
  overdue_tasks: Task[];
  active_goals: Goal[];
  active_debts: Debt[];
  upcoming_subscriptions: Subscription[];
  daily_expenses_chart: DailyExpensePoint[];
  monthly_cashflow_chart: MonthlyCashflowPoint[];
}
