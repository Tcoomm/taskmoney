import { createFallbackRates } from "@/lib/currency";
import type {
  Account,
  BankImport,
  BankTransaction,
  Category,
  CryptoWallet,
  Debt,
  ExchangeAccount,
  ExchangeRates,
  Goal,
  NetWorthSnapshot,
  Subscription,
  Task,
  Transaction,
  User
} from "@/lib/types";

export type LocalData = {
  profile: User;
  accounts: Account[];
  tasks: Task[];
  categories: Category[];
  transactions: Transaction[];
  goals: Goal[];
  debts: Debt[];
  subscriptions: Subscription[];
  cryptoWallets: CryptoWallet[];
  exchangeAccounts: ExchangeAccount[];
  bankImports: BankImport[];
  bankTransactions: BankTransaction[];
  netWorthSnapshots: NetWorthSnapshot[];
  exchangeRates: ExchangeRates;
  nextId: number;
};

const nowIso = () => new Date().toISOString();

export function createEmptyData(): LocalData {
  const created = nowIso();
  return {
    profile: {
      id: 1,
      email: "local@taskmoney.app",
      username: "local",
      display_currency: "RUB",
      created_at: created
    },
    accounts: [
      {
        id: 2,
        name: "Cash RUB",
        type: "cash",
        institution: "Cash",
        currency: "RUB",
        balance: 0,
        is_active: true,
        created_at: created,
        updated_at: created
      }
    ],
    tasks: [],
    categories: [],
    transactions: [],
    goals: [],
    debts: [],
    subscriptions: [],
    cryptoWallets: [],
    exchangeAccounts: [],
    bankImports: [],
    bankTransactions: [],
    netWorthSnapshots: [],
    exchangeRates: createFallbackRates(),
    nextId: 100
  };
}
