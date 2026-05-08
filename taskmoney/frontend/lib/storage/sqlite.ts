import { createEmptyData, type LocalData } from "@/lib/local-data";
import { SQLITE_MIGRATIONS, SQLITE_SCHEMA_VERSION } from "@/lib/storage/migrations";
import type { SqlCommand, SqlParam, StorageBackend } from "@/lib/storage/types";
import type {
  Account,
  AssetBalance,
  BankImport,
  BankTransaction,
  Category,
  CryptoNetwork,
  CryptoWallet,
  CurrencyCode,
  CurrencyRateEntry,
  Debt,
  ExchangeAccount,
  ExchangeBalanceSource,
  ExchangeEnvironment,
  ExchangeProvider,
  Goal,
  NetWorthSnapshot,
  Subscription,
  Task,
  Transaction,
  TransactionSource,
  TransactionType,
  User
} from "@/lib/types";

type SqlRow = Record<string, string | number | null>;

const nowIso = () => new Date().toISOString();

function isTauriRuntime() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function invokeTauri<T>(command: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
}

async function executeScript(sql: string) {
  await invokeTauri("sqlite_execute_script", { sql });
}

async function query(sql: string, params: SqlParam[] = []) {
  return invokeTauri<SqlRow[]>("sqlite_query", { sql, params });
}

async function execute(sql: string, params: SqlParam[] = []) {
  await invokeTauri<number>("sqlite_execute", { sql, params });
}

async function executeCommands(commands: SqlCommand[]) {
  await invokeTauri("sqlite_execute_batch", {
    commands: commands.map((command) => ({ sql: command.sql, params: command.params ?? [] }))
  });
}

function toId(value: string | number | null | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNumber(value: string | number | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(parsed) ? Number(parsed) : 0;
}

function toBool(value: string | number | boolean | null | undefined) {
  return value === true || value === 1 || value === "1";
}

function jsonSetting<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function stringId(value: number | string | null | undefined) {
  return value == null ? null : String(value);
}

function baseParams(entity: { created_at?: string; updated_at?: string }) {
  const created = entity.created_at ?? nowIso();
  return { created, updated: entity.updated_at ?? created };
}

function parseChains(value: string | null): CryptoNetwork[] {
  if (!value) return ["ethereum"];
  try {
    const parsed = JSON.parse(value) as CryptoNetwork[];
    return parsed.length ? parsed : ["ethereum"];
  } catch {
    return ["ethereum"];
  }
}

function rowString(row: SqlRow, key: string, fallback = "") {
  const value = row[key];
  return value == null ? fallback : String(value);
}

async function readSettings() {
  const rows = await query("SELECT key, value FROM settings");
  return rows.reduce<Record<string, string>>((acc, row) => {
    acc[rowString(row, "key")] = rowString(row, "value");
    return acc;
  }, {});
}

function attachBalances(
  sourceType: "wallet" | "exchange",
  sourceId: number,
  sourceName: string,
  rows: SqlRow[]
): AssetBalance[] {
  return rows
    .filter((row) => rowString(row, "source_type") === sourceType && toId(row.source_id) === sourceId)
    .map((row) => ({
      id: rowString(row, "id"),
      source_type: sourceType,
      source_id: sourceId,
      source_name: rowString(row, "source_name", sourceName),
      asset_symbol: rowString(row, "asset"),
      asset_name: rowString(row, "asset_name", rowString(row, "asset")),
      amount: toNumber(row.amount),
      price_usd: toNumber(row.price_usd),
      value_usd: toNumber(row.value_usd),
      value_display: toNumber(row.value_usd),
      display_currency: "USD",
      network: row.network ? (rowString(row, "network") as CryptoNetwork) : null,
      updated_at: rowString(row, "updated_at", nowIso())
    }));
}

function command(sql: string, params: SqlParam[] = []): SqlCommand {
  return { sql, params };
}

function serializeState(data: LocalData): SqlCommand[] {
  const commands: SqlCommand[] = [
    command("DELETE FROM asset_balances"),
    command("DELETE FROM bank_transactions"),
    command("DELETE FROM bank_imports"),
    command("DELETE FROM transactions"),
    command("DELETE FROM accounts"),
    command("DELETE FROM categories"),
    command("DELETE FROM tasks"),
    command("DELETE FROM goals"),
    command("DELETE FROM debts"),
    command("DELETE FROM subscriptions"),
    command("DELETE FROM crypto_wallets"),
    command("DELETE FROM exchange_accounts"),
    command("DELETE FROM net_worth_snapshots"),
    command("DELETE FROM currency_rates")
  ];

  for (const account of data.accounts ?? []) {
    const { created, updated } = baseParams(account);
    commands.push(
      command(
        `INSERT INTO accounts (id, name, type, institution, currency, balance, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(account.id),
          account.name,
          account.type,
          account.institution ?? null,
          account.currency,
          toNumber(account.balance),
          account.is_active ? 1 : 0,
          created,
          updated
        ]
      )
    );
  }

  for (const category of data.categories ?? []) {
    const { created, updated } = baseParams(category);
    commands.push(
      command(
        `INSERT INTO categories (id, name, type, color, icon, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [stringId(category.id), category.name, category.type, category.color, category.icon, created, updated]
      )
    );
  }

  for (const transaction of data.transactions ?? []) {
    const { created, updated } = baseParams(transaction);
    const kind = transaction.kind ?? transaction.type;
    commands.push(
      command(
        `INSERT INTO transactions (
          id, account_id, target_account_id, kind, amount, currency, title, description,
          category_id, date, source, external_id, transfer_group_id, linked_transaction_id,
          raw_description, original_amount, original_currency, base_amount, base_currency,
          exchange_rate, exchange_rate_date, exchange_rate_source, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(transaction.id),
          stringId(transaction.account_id),
          stringId(transaction.target_account_id),
          kind,
          toNumber(transaction.amount),
          transaction.currency,
          transaction.title,
          transaction.description ?? null,
          stringId(transaction.category_id),
          transaction.date,
          transaction.source ?? "manual",
          transaction.external_id ?? null,
          transaction.transfer_group_id ?? null,
          stringId(transaction.linked_transaction_id),
          transaction.raw_description ?? transaction.description ?? null,
          toNumber(transaction.originalAmount ?? transaction.amount),
          transaction.originalCurrency ?? transaction.currency,
          toNumber(transaction.baseAmount ?? transaction.amount),
          transaction.baseCurrency ?? transaction.currency,
          toNumber(transaction.exchangeRate ?? 1),
          transaction.exchangeRateDate ?? null,
          transaction.exchangeRateSource ?? "manual",
          created,
          updated
        ]
      )
    );
  }

  for (const task of data.tasks ?? []) {
    const { created, updated } = baseParams(task);
    commands.push(
      command(
        `INSERT INTO tasks (id, title, description, status, priority, due_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [stringId(task.id), task.title, task.description ?? null, task.status, task.priority, task.due_date ?? null, created, updated]
      )
    );
  }

  for (const goal of data.goals ?? []) {
    const { created, updated } = baseParams(goal);
    commands.push(
      command(
        `INSERT INTO goals (id, title, target_amount, current_amount, currency, deadline, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(goal.id),
          goal.title,
          toNumber(goal.target_amount),
          toNumber(goal.current_amount),
          (goal as Goal & { currency?: CurrencyCode }).currency ?? data.profile.display_currency ?? "RUB",
          goal.deadline ?? null,
          goal.description ?? null,
          created,
          updated
        ]
      )
    );
  }

  for (const debt of data.debts ?? []) {
    const { created, updated } = baseParams(debt);
    commands.push(
      command(
        `INSERT INTO debts (id, person_name, amount, currency, type, status, due_date, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(debt.id),
          debt.person_name,
          toNumber(debt.amount),
          (debt as Debt & { currency?: CurrencyCode }).currency ?? data.profile.display_currency ?? "RUB",
          debt.type,
          debt.status,
          debt.due_date ?? null,
          debt.description ?? null,
          created,
          updated
        ]
      )
    );
  }

  for (const subscription of data.subscriptions ?? []) {
    const { created, updated } = baseParams(subscription);
    commands.push(
      command(
        `INSERT INTO subscriptions (id, title, amount, currency, billing_period, next_payment_date, category_id, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(subscription.id),
          subscription.title,
          toNumber(subscription.amount),
          (subscription as Subscription & { currency?: CurrencyCode }).currency ?? data.profile.display_currency ?? "RUB",
          subscription.billing_period,
          subscription.next_payment_date ?? null,
          stringId((subscription as Subscription & { category_id?: number | null }).category_id),
          subscription.is_active ? 1 : 0,
          created,
          updated
        ]
      )
    );
  }

  for (const wallet of data.cryptoWallets ?? []) {
    const { created, updated } = baseParams(wallet);
    commands.push(
      command(
        `INSERT INTO crypto_wallets (id, name, address, chains, last_updated_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(wallet.id),
          wallet.label,
          wallet.address,
          JSON.stringify(wallet.networks ?? ["ethereum"]),
          wallet.last_updated_at ?? null,
          created,
          updated
        ]
      )
    );
  }

  for (const account of data.exchangeAccounts ?? []) {
    const { created, updated } = baseParams(account);
    commands.push(
      command(
        `INSERT INTO exchange_accounts (
          id, name, exchange, environment, api_key, api_secret_encrypted, api_key_hint,
          is_read_only_confirmed, balance_source, last_error, last_updated_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(account.id),
          account.label,
          account.provider,
          account.environment,
          account.api_key,
          account.api_secret,
          account.api_key_hint,
          account.read_only_confirmed ? 1 : 0,
          account.balance_source,
          account.last_error ?? null,
          account.last_updated_at ?? null,
          created,
          updated
        ]
      )
    );
  }

  const balances = [
    ...(data.cryptoWallets ?? []).flatMap((wallet) => wallet.balances ?? []),
    ...(data.exchangeAccounts ?? []).flatMap((account) => account.balances ?? [])
  ];
  for (const balance of balances) {
    commands.push(
      command(
        `INSERT INTO asset_balances (
          id, source_type, source_id, source_name, asset, asset_name, amount, price_usd, value_usd, network, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          balance.id,
          balance.source_type,
          stringId(balance.source_id),
          balance.source_name,
          balance.asset_symbol,
          balance.asset_name,
          toNumber(balance.amount),
          toNumber(balance.price_usd),
          toNumber(balance.value_usd),
          balance.network ?? null,
          balance.updated_at ?? nowIso()
        ]
      )
    );
  }

  for (const item of data.bankImports ?? []) {
    commands.push(
      command(
        `INSERT INTO bank_imports (
          id, bank_name, account_id, file_name, file_hash, imported_count,
          skipped_duplicates_count, detected_transfers_count, errors_count, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(item.id),
          item.bank_name,
          stringId(item.account_id),
          item.file_name,
          item.file_hash ?? null,
          item.imported_count,
          item.skipped_duplicates_count,
          item.detected_transfers_count,
          item.errors_count,
          item.created_at
        ]
      )
    );
  }

  for (const item of data.bankTransactions ?? []) {
    commands.push(
      command(
        `INSERT INTO bank_transactions (
          id, import_id, account_id, transaction_id, raw_date, raw_amount, raw_currency,
          raw_description, raw_operation_type, parsed_date, parsed_amount, parsed_currency,
          parsed_kind, status, error_message, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(item.id),
          stringId(item.import_id),
          stringId(item.account_id),
          stringId(item.transaction_id),
          item.raw_date ?? null,
          item.raw_amount ?? null,
          item.raw_currency ?? null,
          item.raw_description ?? null,
          item.raw_operation_type ?? null,
          item.parsed_date ?? null,
          item.parsed_amount == null ? null : toNumber(item.parsed_amount),
          item.parsed_currency ?? null,
          item.parsed_kind ?? null,
          item.status,
          item.error_message ?? null,
          item.created_at
        ]
      )
    );
  }

  for (const item of data.netWorthSnapshots ?? []) {
    commands.push(
      command(
        `INSERT INTO net_worth_snapshots (
          id, date, total_value, currency, fiat_value, crypto_wallet_value, exchange_value, debts_value, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(item.id),
          item.date,
          toNumber(item.total_value),
          item.currency,
          toNumber(item.fiat_value),
          toNumber(item.crypto_wallet_value),
          toNumber(item.exchange_value),
          toNumber(item.debts_value),
          item.created_at
        ]
      )
    );
  }

  for (const item of data.currencyRates ?? []) {
    commands.push(
      command(
        `INSERT INTO currency_rates (id, from_currency, to_currency, rate, date, source, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          stringId(item.id),
          item.fromCurrency,
          item.toCurrency,
          toNumber(item.rate),
          item.date ?? null,
          item.source,
          item.createdAt
        ]
      )
    );
  }

  commands.push(
    command(
      `INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`,
      ["profile", JSON.stringify(data.profile), nowIso()]
    ),
    command(
      `INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`,
      ["exchangeRates", JSON.stringify(data.exchangeRates), nowIso()]
    ),
    command(`INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`, [
      "nextId",
      String(data.nextId ?? 100),
      nowIso()
    ]),
    command(`INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`, [
      "schema_version",
      String(SQLITE_SCHEMA_VERSION),
      nowIso()
    ])
  );

  return commands;
}

async function deserializeState(): Promise<LocalData | null> {
  const empty = createEmptyData();
  const settings = await readSettings();
  const [accountRows, categoryRows, transactionRows, taskRows, goalRows, debtRows, subscriptionRows] = await Promise.all([
    query("SELECT * FROM accounts ORDER BY created_at ASC"),
    query("SELECT * FROM categories ORDER BY created_at ASC"),
    query("SELECT * FROM transactions ORDER BY date DESC, created_at DESC"),
    query("SELECT * FROM tasks ORDER BY created_at DESC"),
    query("SELECT * FROM goals ORDER BY created_at DESC"),
    query("SELECT * FROM debts ORDER BY created_at DESC"),
    query("SELECT * FROM subscriptions ORDER BY created_at DESC")
  ]);
  const [walletRows, exchangeRows, balanceRows, importRows, bankTransactionRows, snapshotRows, currencyRateRows] = await Promise.all([
    query("SELECT * FROM crypto_wallets ORDER BY created_at DESC"),
    query("SELECT * FROM exchange_accounts ORDER BY created_at DESC"),
    query("SELECT * FROM asset_balances"),
    query("SELECT * FROM bank_imports ORDER BY created_at DESC"),
    query("SELECT * FROM bank_transactions ORDER BY created_at DESC"),
    query("SELECT * FROM net_worth_snapshots ORDER BY date DESC"),
    query("SELECT * FROM currency_rates ORDER BY created_at DESC")
  ]);

  const profile = jsonSetting<User>(settings.profile ?? null, empty.profile);
  const exchangeRates = jsonSetting(settings.exchangeRates ?? null, empty.exchangeRates);
  const hasUserData =
    accountRows.length ||
    categoryRows.length ||
    transactionRows.length ||
    taskRows.length ||
    goalRows.length ||
    debtRows.length ||
    subscriptionRows.length ||
    walletRows.length ||
    exchangeRows.length;

  if (!hasUserData && !settings.profile) return null;

  const accounts: Account[] = accountRows.map((row) => ({
    id: toId(row.id),
    name: rowString(row, "name"),
    type: rowString(row, "type") as Account["type"],
    institution: row.institution == null ? null : rowString(row, "institution"),
    currency: rowString(row, "currency", "RUB") as CurrencyCode,
    balance: toNumber(row.balance),
    is_active: toBool(row.is_active),
    created_at: rowString(row, "created_at"),
    updated_at: rowString(row, "updated_at")
  }));

  const categories: Category[] = categoryRows.map((row) => ({
    id: toId(row.id),
    user_id: profile.id,
    name: rowString(row, "name"),
    type: rowString(row, "type") as Category["type"],
    color: rowString(row, "color", "#737373"),
    icon: rowString(row, "icon", "wallet"),
    created_at: rowString(row, "created_at"),
    updated_at: rowString(row, "updated_at")
  }));

  const transactions: Transaction[] = transactionRows.map((row) => ({
    id: toId(row.id),
    user_id: profile.id,
    type: rowString(row, "kind") as TransactionType,
    kind: rowString(row, "kind") as TransactionType,
    account_id: row.account_id == null ? null : toId(row.account_id),
    target_account_id: row.target_account_id == null ? null : toId(row.target_account_id),
    amount: toNumber(row.amount),
    currency: rowString(row, "currency", "RUB") as CurrencyCode,
    originalAmount: row.original_amount == null ? toNumber(row.amount) : toNumber(row.original_amount),
    originalCurrency: rowString(row, "original_currency", rowString(row, "currency", "RUB")) as CurrencyCode,
    baseAmount: row.base_amount == null ? toNumber(row.amount) : toNumber(row.base_amount),
    baseCurrency: rowString(row, "base_currency", rowString(row, "currency", "RUB")) as CurrencyCode,
    exchangeRate: row.exchange_rate == null ? 1 : toNumber(row.exchange_rate),
    exchangeRateDate: row.exchange_rate_date == null ? null : rowString(row, "exchange_rate_date"),
    exchangeRateSource: rowString(row, "exchange_rate_source", "manual") as Transaction["exchangeRateSource"],
    category_id: row.category_id == null ? null : toId(row.category_id),
    title: rowString(row, "title"),
    description: row.description == null ? null : rowString(row, "description"),
    date: rowString(row, "date"),
    source: (row.source == null ? "manual" : rowString(row, "source")) as TransactionSource,
    external_id: row.external_id == null ? null : rowString(row, "external_id"),
    transfer_group_id: row.transfer_group_id == null ? null : rowString(row, "transfer_group_id"),
    linked_transaction_id: row.linked_transaction_id == null ? null : toId(row.linked_transaction_id),
    raw_description: row.raw_description == null ? null : rowString(row, "raw_description"),
    created_at: rowString(row, "created_at"),
    updated_at: rowString(row, "updated_at")
  }));

  const tasks: Task[] = taskRows.map((row) => ({
    id: toId(row.id),
    user_id: profile.id,
    title: rowString(row, "title"),
    description: row.description == null ? null : rowString(row, "description"),
    status: rowString(row, "status") as Task["status"],
    priority: rowString(row, "priority") as Task["priority"],
    due_date: row.due_date == null ? null : rowString(row, "due_date"),
    created_at: rowString(row, "created_at"),
    updated_at: rowString(row, "updated_at")
  }));

  const goals: Goal[] = goalRows.map((row) => ({
    id: toId(row.id),
    user_id: profile.id,
    title: rowString(row, "title"),
    target_amount: toNumber(row.target_amount),
    current_amount: toNumber(row.current_amount),
    currency: rowString(row, "currency", "RUB") as CurrencyCode,
    deadline: row.deadline == null ? null : rowString(row, "deadline"),
    description: row.description == null ? null : rowString(row, "description"),
    created_at: rowString(row, "created_at"),
    updated_at: rowString(row, "updated_at")
  } as Goal));

  const debts: Debt[] = debtRows.map((row) => ({
    id: toId(row.id),
    user_id: profile.id,
    person_name: rowString(row, "person_name"),
    amount: toNumber(row.amount),
    currency: rowString(row, "currency", "RUB") as CurrencyCode,
    type: rowString(row, "type") as Debt["type"],
    status: rowString(row, "status") as Debt["status"],
    due_date: row.due_date == null ? null : rowString(row, "due_date"),
    description: row.description == null ? null : rowString(row, "description"),
    created_at: rowString(row, "created_at"),
    updated_at: rowString(row, "updated_at")
  } as Debt));

  const subscriptions: Subscription[] = subscriptionRows.map((row) => ({
    id: toId(row.id),
    user_id: profile.id,
    title: rowString(row, "title"),
    amount: toNumber(row.amount),
    currency: rowString(row, "currency", "RUB") as CurrencyCode,
    billing_period: rowString(row, "billing_period") as Subscription["billing_period"],
    next_payment_date: rowString(row, "next_payment_date"),
    category_id: row.category_id == null ? null : toId(row.category_id),
    is_active: toBool(row.is_active),
    created_at: rowString(row, "created_at"),
    updated_at: rowString(row, "updated_at")
  } as Subscription));

  const cryptoWallets: CryptoWallet[] = walletRows.map((row) => {
    const id = toId(row.id);
    const label = rowString(row, "name");
    return {
      id,
      user_id: profile.id,
      label,
      address: rowString(row, "address"),
      networks: parseChains(rowString(row, "chains")),
      balances: attachBalances("wallet", id, label, balanceRows),
      last_updated_at: row.last_updated_at == null ? null : rowString(row, "last_updated_at"),
      created_at: rowString(row, "created_at"),
      updated_at: rowString(row, "updated_at")
    };
  });

  const exchangeAccounts: ExchangeAccount[] = exchangeRows.map((row) => {
    const id = toId(row.id);
    const label = rowString(row, "name");
    return {
      id,
      user_id: profile.id,
      provider: rowString(row, "exchange") as ExchangeProvider,
      environment: rowString(row, "environment", "mainnet") as ExchangeEnvironment,
      label,
      api_key: rowString(row, "api_key"),
      api_secret: rowString(row, "api_secret_encrypted"),
      api_key_hint: rowString(row, "api_key_hint"),
      read_only_confirmed: toBool(row.is_read_only_confirmed),
      balance_source: rowString(row, "balance_source", "cached") as ExchangeBalanceSource,
      last_error: row.last_error == null ? null : rowString(row, "last_error"),
      balances: attachBalances("exchange", id, label, balanceRows),
      last_updated_at: row.last_updated_at == null ? null : rowString(row, "last_updated_at"),
      created_at: rowString(row, "created_at"),
      updated_at: rowString(row, "updated_at")
    };
  });

  const bankImports: BankImport[] = importRows.map((row) => ({
    id: toId(row.id),
    bank_name: rowString(row, "bank_name"),
    account_id: row.account_id == null ? null : toId(row.account_id),
    file_name: rowString(row, "file_name"),
    file_hash: row.file_hash == null ? null : rowString(row, "file_hash"),
    imported_count: toNumber(row.imported_count),
    skipped_duplicates_count: toNumber(row.skipped_duplicates_count),
    detected_transfers_count: toNumber(row.detected_transfers_count),
    errors_count: toNumber(row.errors_count),
    created_at: rowString(row, "created_at")
  }));

  const bankTransactions: BankTransaction[] = bankTransactionRows.map((row) => ({
    id: toId(row.id),
    import_id: toId(row.import_id),
    account_id: row.account_id == null ? null : toId(row.account_id),
    transaction_id: row.transaction_id == null ? null : toId(row.transaction_id),
    raw_date: row.raw_date == null ? null : rowString(row, "raw_date"),
    raw_amount: row.raw_amount == null ? null : rowString(row, "raw_amount"),
    raw_currency: row.raw_currency == null ? null : rowString(row, "raw_currency"),
    raw_description: row.raw_description == null ? null : rowString(row, "raw_description"),
    raw_operation_type: row.raw_operation_type == null ? null : rowString(row, "raw_operation_type"),
    parsed_date: row.parsed_date == null ? null : rowString(row, "parsed_date"),
    parsed_amount: row.parsed_amount == null ? null : toNumber(row.parsed_amount),
    parsed_currency: row.parsed_currency == null ? null : (rowString(row, "parsed_currency") as CurrencyCode),
    parsed_kind: row.parsed_kind == null ? null : (rowString(row, "parsed_kind") as TransactionType),
    status: rowString(row, "status", "pending") as BankTransaction["status"],
    error_message: row.error_message == null ? null : rowString(row, "error_message"),
    created_at: rowString(row, "created_at")
  }));

  const netWorthSnapshots: NetWorthSnapshot[] = snapshotRows.map((row) => ({
    id: toId(row.id),
    date: rowString(row, "date"),
    total_value: toNumber(row.total_value),
    currency: rowString(row, "currency", "RUB") as CurrencyCode,
    fiat_value: toNumber(row.fiat_value),
    crypto_wallet_value: toNumber(row.crypto_wallet_value),
    exchange_value: toNumber(row.exchange_value),
    debts_value: toNumber(row.debts_value),
    created_at: rowString(row, "created_at")
  }));

  const currencyRates: CurrencyRateEntry[] = currencyRateRows.map((row) => ({
    id: toId(row.id),
    fromCurrency: rowString(row, "from_currency", "RUB") as CurrencyCode,
    toCurrency: rowString(row, "to_currency", "RUB") as CurrencyCode,
    rate: toNumber(row.rate),
    date: row.date == null ? null : rowString(row, "date"),
    source: rowString(row, "source", "manual") as CurrencyRateEntry["source"],
    createdAt: rowString(row, "created_at")
  }));

  return {
    ...empty,
    profile,
    accounts,
    categories,
    transactions,
    tasks,
    goals,
    debts,
    subscriptions,
    cryptoWallets,
    exchangeAccounts,
    bankImports,
    bankTransactions,
    netWorthSnapshots,
    currencyRates,
    exchangeRates,
    nextId: Number(settings.nextId ?? 100)
  };
}

export const sqliteStorage: StorageBackend = {
  isAvailable: isTauriRuntime,
  async initialize() {
    if (!isTauriRuntime()) throw new Error("SQLite storage is available only inside the Tauri desktop runtime.");
    let currentVersion = 0;
    try {
      const rows = await query("SELECT value FROM settings WHERE key = ?", ["schema_version"]);
      currentVersion = Number(rows[0]?.value ?? 0);
    } catch {
      currentVersion = 0;
    }
    for (const migration of SQLITE_MIGRATIONS.filter((item) => item.version > currentVersion)) {
      await executeScript(migration.sql);
      await execute("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)", [
        "schema_version",
        String(migration.version),
        nowIso()
      ]);
    }
  },
  async readState() {
    await this.initialize();
    return deserializeState();
  },
  async writeState(data: LocalData) {
    await this.initialize();
    await executeCommands(serializeState(data));
  },
  async resetState(data: LocalData) {
    await this.writeState(data);
  },
  async getSetting(key: string) {
    await this.initialize();
    const rows = await query("SELECT value FROM settings WHERE key = ?", [key]);
    return rows[0] ? rowString(rows[0], "value") : null;
  },
  async setSetting(key: string, value: string) {
    await this.initialize();
    await execute("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)", [key, value, nowIso()]);
  }
};
