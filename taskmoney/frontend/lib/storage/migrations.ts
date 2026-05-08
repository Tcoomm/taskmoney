export const SQLITE_SCHEMA_VERSION = 2;

export const SQLITE_MIGRATIONS = [
  {
    version: 1,
    sql: `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('bank', 'cash', 'exchange', 'wallet', 'manual')),
  institution TEXT,
  currency TEXT NOT NULL,
  balance REAL DEFAULT 0,
  is_active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  color TEXT,
  icon TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  target_account_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense', 'transfer')),
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  category_id TEXT,
  date TEXT NOT NULL,
  source TEXT CHECK (source IS NULL OR source IN ('manual', 'bank_import', 'crypto', 'exchange', 'migration')),
  external_id TEXT,
  transfer_group_id TEXT,
  linked_transaction_id TEXT,
  raw_description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bank_imports (
  id TEXT PRIMARY KEY,
  bank_name TEXT NOT NULL,
  account_id TEXT,
  file_name TEXT NOT NULL,
  file_hash TEXT,
  imported_count INTEGER DEFAULT 0,
  skipped_duplicates_count INTEGER DEFAULT 0,
  detected_transfers_count INTEGER DEFAULT 0,
  errors_count INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bank_transactions (
  id TEXT PRIMARY KEY,
  import_id TEXT NOT NULL,
  account_id TEXT,
  transaction_id TEXT,
  raw_date TEXT,
  raw_amount TEXT,
  raw_currency TEXT,
  raw_description TEXT,
  raw_operation_type TEXT,
  parsed_date TEXT,
  parsed_amount REAL,
  parsed_currency TEXT,
  parsed_kind TEXT,
  status TEXT CHECK (status IS NULL OR status IN ('pending', 'imported', 'duplicate', 'transfer_detected', 'error')),
  error_message TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL,
  priority TEXT NOT NULL,
  due_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  target_amount REAL NOT NULL,
  current_amount REAL DEFAULT 0,
  currency TEXT NOT NULL,
  deadline TEXT,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS debts (
  id TEXT PRIMARY KEY,
  person_name TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('i_owe', 'owes_me')),
  status TEXT NOT NULL CHECK (status IN ('active', 'closed')),
  due_date TEXT,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  billing_period TEXT NOT NULL CHECK (billing_period IN ('weekly', 'monthly', 'yearly')),
  next_payment_date TEXT,
  category_id TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS crypto_wallets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  chains TEXT NOT NULL,
  last_updated_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exchange_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  exchange TEXT NOT NULL,
  environment TEXT NOT NULL CHECK (environment IN ('testnet', 'mainnet')),
  api_key TEXT,
  api_secret_encrypted TEXT,
  api_key_hint TEXT,
  is_read_only_confirmed INTEGER DEFAULT 0,
  balance_source TEXT,
  last_error TEXT,
  last_updated_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_balances (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL CHECK (source_type IN ('wallet', 'exchange', 'manual')),
  source_id TEXT NOT NULL,
  source_name TEXT,
  asset TEXT NOT NULL,
  asset_name TEXT,
  amount REAL NOT NULL,
  price_usd REAL,
  value_usd REAL,
  network TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS net_worth_snapshots (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  total_value REAL NOT NULL,
  currency TEXT NOT NULL,
  fiat_value REAL DEFAULT 0,
  crypto_wallet_value REAL DEFAULT 0,
  exchange_value REAL DEFAULT 0,
  debts_value REAL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_kind ON transactions(kind);
CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category_id ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_transfer_group_id ON transactions(transfer_group_id);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_import_id ON bank_transactions(import_id);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_account_id ON bank_transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_bank_imports_file_hash ON bank_imports(file_hash);
CREATE INDEX IF NOT EXISTS idx_asset_balances_source ON asset_balances(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_net_worth_snapshots_date ON net_worth_snapshots(date);
`
  },
  {
    version: 2,
    sql: `
ALTER TABLE transactions ADD COLUMN original_amount REAL;
ALTER TABLE transactions ADD COLUMN original_currency TEXT;
ALTER TABLE transactions ADD COLUMN base_amount REAL;
ALTER TABLE transactions ADD COLUMN base_currency TEXT;
ALTER TABLE transactions ADD COLUMN exchange_rate REAL;
ALTER TABLE transactions ADD COLUMN exchange_rate_date TEXT;
ALTER TABLE transactions ADD COLUMN exchange_rate_source TEXT;

CREATE TABLE IF NOT EXISTS currency_rates (
  id TEXT PRIMARY KEY,
  from_currency TEXT NOT NULL,
  to_currency TEXT NOT NULL,
  rate REAL NOT NULL,
  date TEXT,
  source TEXT NOT NULL CHECK (source IN ('manual', 'cached', 'cbr', 'coingecko', 'mock', 'fallback')),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_currency_rates_pair_date ON currency_rates(from_currency, to_currency, date);
`
  }
];
