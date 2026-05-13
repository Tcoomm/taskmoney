import { storage } from "@/lib/storage";
import type { CommitBankImportInput } from "@/lib/bank-import/types";
import type {
  Account,
  Category,
  CryptoNetwork,
  CryptoWallet,
  CurrencyCode,
  Debt,
  DebtStatus,
  DebtType,
  ExchangeAccount,
  ExchangeEnvironment,
  ExchangeProvider,
  Goal,
  Subscription,
  Task,
  TaskPriority,
  TaskStatus,
  Transaction,
  TransactionType,
  User
} from "@/lib/types";

export const api = {
  auth: {
    async login(email: string): Promise<User> {
      return storage.profile.update({ email, username: email.split("@")[0] || "local" });
    },
    async register(email: string, username: string): Promise<User> {
      return storage.profile.update({ email, username });
    },
    me: (): Promise<User> => storage.profile.get()
  },
  dashboard: {
    summary: () => storage.dashboard.summary()
  },
  currency: {
    settings: () => storage.currency.getSettings(),
    setDisplayCurrency: (currency: CurrencyCode) => storage.currency.setDisplayCurrency(currency),
    refreshRates: () => storage.currency.refreshRates()
  },
  assets: {
    summary: () => storage.assets.summary(),
    refreshAll: () => storage.assets.refreshAll(),
    wallets: {
      list: () => storage.assets.wallets.list(),
      create: (body: { label: string; address: string; networks: CryptoNetwork[] }) => storage.assets.wallets.create(body),
      update: (id: number, body: Partial<Pick<CryptoWallet, "label" | "address" | "networks">>) =>
        storage.assets.wallets.update(id, body),
      delete: (id: number) => storage.assets.wallets.delete(id),
      refresh: (id: number) => storage.assets.wallets.refresh(id),
      refreshAll: () => storage.assets.wallets.refreshAll()
    },
    exchanges: {
      list: () => storage.assets.exchanges.list(),
      create: (body: {
        provider: ExchangeProvider;
        environment: ExchangeEnvironment;
        label: string;
        api_key: string;
        api_secret: string;
        api_key_hint: string;
        read_only_confirmed: boolean;
      }) => storage.assets.exchanges.create(body),
      update: (
        id: number,
        body: Partial<
          Pick<
            ExchangeAccount,
            "provider" | "environment" | "label" | "api_key" | "api_secret" | "api_key_hint" | "read_only_confirmed"
          >
        >
      ) => storage.assets.exchanges.update(id, body),
      delete: (id: number) => storage.assets.exchanges.delete(id),
      refresh: (id: number) => storage.assets.exchanges.refresh(id),
      refreshAll: () => storage.assets.exchanges.refreshAll()
    }
  },
  tasks: {
    list: (filters?: { status?: TaskStatus | "all"; priority?: TaskPriority | "all" }) => storage.tasks.list(filters),
    create: (body: Partial<Task>) => storage.tasks.create(body),
    update: (id: number, body: Partial<Task>) => storage.tasks.update(id, body),
    delete: (id: number) => storage.tasks.delete(id)
  },
  categories: {
    list: (type?: Category["type"] | "all") => storage.categories.list(type),
    create: (body: Pick<Category, "name" | "type" | "color" | "icon">) => storage.categories.create(body),
    update: (id: number, body: Partial<Category>) => storage.categories.update(id, body),
    delete: (id: number) => storage.categories.delete(id),
    merge: (sourceIds: number[], targetId: number) => storage.categories.merge(sourceIds, targetId)
  },
  transactions: {
    list: (type?: TransactionType | "all") => storage.transactions.list(type),
    create: (body: {
      type: TransactionType;
      amount: number;
      currency?: CurrencyCode;
      account_id?: number | null;
      target_account_id?: number | null;
      category_id?: number | null;
      title: string;
      description?: string | null;
      date: string;
    }) => storage.transactions.create(body),
    update: (id: number, body: Partial<Transaction>) => storage.transactions.update(id, body),
    delete: (id: number) => storage.transactions.delete(id)
  },
  accounts: {
    list: (includeArchived?: boolean) => storage.accounts.list(includeArchived),
    create: (body: {
      name: string;
      type: Account["type"];
      institution?: string | null;
      currency: CurrencyCode;
      balance?: number;
      is_active?: boolean;
    }) => storage.accounts.create(body),
    update: (id: number, body: Partial<Account>) => storage.accounts.update(id, body),
    archive: (id: number) => storage.accounts.archive(id)
  },
  bankImports: {
    history: () => storage.bankImports.history(),
    hasFileHash: (fileHash: string) => storage.bankImports.hasFileHash(fileHash),
    commit: (input: CommitBankImportInput) => storage.bankImports.commit(input)
  },
  goals: {
    list: () => storage.goals.list(),
    create: (body: Partial<Goal>) => storage.goals.create(body),
    update: (id: number, body: Partial<Goal>) => storage.goals.update(id, body),
    delete: (id: number) => storage.goals.delete(id)
  },
  debts: {
    list: () => storage.debts.list(),
    create: (body: {
      person_name: string;
      amount: number;
      type: DebtType;
      status?: DebtStatus;
      due_date?: string | null;
      description?: string | null;
    }) => storage.debts.create(body),
    update: (id: number, body: Partial<Debt>) => storage.debts.update(id, body),
    delete: (id: number) => storage.debts.delete(id)
  },
  subscriptions: {
    list: () => storage.subscriptions.list(),
    create: (body: {
      title: string;
      amount: number;
      billing_period: Subscription["billing_period"];
      next_payment_date: string;
      category?: string | null;
      is_active?: boolean;
    }) => storage.subscriptions.create(body),
    update: (id: number, body: Partial<Subscription>) => storage.subscriptions.update(id, body),
    delete: (id: number) => storage.subscriptions.delete(id)
  }
};
