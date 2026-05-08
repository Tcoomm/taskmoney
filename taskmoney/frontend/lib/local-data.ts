import { createFallbackRates } from "@/lib/currency";
import { categoryDisplayColor } from "@/lib/category-colors";
import type {
  Account,
  BankImport,
  BankTransaction,
  Category,
  CurrencyRateEntry,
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
  currencyRates: CurrencyRateEntry[];
  exchangeRates: ExchangeRates;
  nextId: number;
};

const nowIso = () => new Date().toISOString();

export function createDefaultCategories(userId = 1, created = nowIso()): Category[] {
  const expenseNames = [
    "Продукты",
    "Кафе и рестораны",
    "Транспорт",
    "Такси",
    "Связь",
    "Подписки",
    "Маркетплейсы",
    "Электроника",
    "Здоровье",
    "Дом и ремонт",
    "Развлечения",
    "Крипта",
    "Алкоголь",
    "Комиссии",
    "Переводы",
    "Прочее"
  ];
  const incomeNames = ["Возвраты", "Зарплата", "Подарки", "Долги", "Прочее"];
  return [
    ...expenseNames.map((name, index) => ({
      id: 10 + index,
      user_id: userId,
      name,
      type: "expense" as const,
      color: categoryDisplayColor({ name, type: "expense", color: "" }),
      icon: "wallet",
      created_at: created,
      updated_at: created
    })),
    ...incomeNames.map((name, index) => ({
      id: 50 + index,
      user_id: userId,
      name,
      type: "income" as const,
      color: categoryDisplayColor({ name, type: "income", color: "" }),
      icon: "wallet",
      created_at: created,
      updated_at: created
    }))
  ];
}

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
    categories: createDefaultCategories(1, created),
    transactions: [],
    goals: [],
    debts: [],
    subscriptions: [],
    cryptoWallets: [],
    exchangeAccounts: [],
    bankImports: [],
    bankTransactions: [],
    netWorthSnapshots: [],
    currencyRates: [],
    exchangeRates: createFallbackRates(),
    nextId: 100
  };
}
