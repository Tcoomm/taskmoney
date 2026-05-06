"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { enUS, ru } from "date-fns/locale";

import { getStoredSetting, setStoredSetting } from "@/lib/storage/index";
import type {
  BillingPeriod,
  CryptoNetwork,
  DebtStatus,
  DebtType,
  ExchangeBalanceSource,
  ExchangeEnvironment,
  ExchangeProvider,
  NetWorthBreakdownItem,
  TaskPriority,
  TaskStatus,
  TransactionType
} from "@/lib/types";

export type Language = "ru" | "en";

const LANGUAGE_KEY = "taskmoney-language";

const dictionaries = {
  ru: {
    app: {
      tagline: "Личный дашборд",
      workspace: "Рабочее пространство TaskMoney",
      workspaceSubtitle: "Задачи, деньги и обязательства остаются на этом устройстве.",
      offlineTitle: "Работает офлайн",
      offlineDescription: "Данные хранятся локально в SQLite на этом устройстве.",
      openMenu: "Открыть меню",
      closeMenu: "Закрыть меню"
    },
    nav: {
      dashboard: "Обзор",
      tasks: "Задачи",
      finances: "Финансы",
      goals: "Цели",
      debts: "Долги",
      assets: "Активы",
      subscriptions: "Подписки"
    },
    controls: {
      language: "Язык",
      displayCurrency: "Валюта отображения",
      updateRates: "Обновить курс ЦБ",
      resetData: "Сбросить данные",
      exportJson: "Экспорт JSON",
      importJson: "Импорт JSON",
      fallbackRates: "Резервные курсы",
      fallbackRate: "Резервный курс",
      cbr: "ЦБ РФ",
      actionFailed: "Не удалось выполнить действие",
      currencyReadError: "Не удалось прочитать настройки валюты",
      sensitiveExportWarning: "Backup может содержать read-only API secrets бирж. Экспортировать JSON?"
    },
    theme: {
      toggle: "Переключить тему",
      light: "Включить светлую тему",
      dark: "Включить темную тему"
    },
    common: {
      close: "Закрыть",
      delete: "Удалить",
      empty: "Пока пусто.",
      noDate: "Без даты",
      noDueDate: "Без срока",
      dateShort: "d MMM",
      dateTime: "d MMM, HH:mm",
      dateFull: "d MMM yyyy"
    },
    dashboard: {
      title: "Обзор",
      subtitle: "Коротко о задачах, деньгах, целях и платежах.",
      loading: "Загружаю обзор...",
      error: "Не удалось загрузить обзор",
      noData: "Нет данных для обзора",
      fallbackRates: "резервные курсы",
      cbr: "ЦБ РФ",
      income: "Доходы",
      incomeCaption: "За текущий месяц",
      expenses: "Расходы",
      expensesCaption: "Потрачено за месяц",
      balance: "Баланс",
      balanceCaption: "Доходы минус расходы",
      overdue: "Просрочено",
      overdueCaption: "Задачи требуют внимания",
      netWorth: "Общий капитал",
      netWorthCaption: "Фиат, цели, долги и активы",
      transfers: "Перемещения",
      transfersCaption: "Между своими счетами",
      dailyExpenses: "Расходы по дням",
      noExpensesThisMonth: "В этом месяце расходов нет",
      expenseCategories: "Категории расходов",
      noCategoryData: "Пока нет данных по категориям",
      upcomingTasks: "Ближайшие задачи",
      noUpcomingTasks: "Ближайших задач нет",
      upcomingSubscriptions: "Ближайшие подписки",
      noUpcomingPayments: "В ближайшие 30 дней платежей нет"
    },
    tasks: {
      title: "Задачи",
      activeCount: (count: number) => `Активных задач: ${count}`,
      newTask: "Новая задача",
      createTitle: "Создать задачу",
      createDescription: "Добавьте приоритет и срок, чтобы задача попала в обзор.",
      formTitle: "Название",
      description: "Описание",
      status: "Статус",
      priority: "Приоритет",
      dueDate: "Срок",
      create: "Создать задачу",
      taskList: "Список задач",
      loading: "Загружаю задачи...",
      loadError: "Не удалось загрузить задачи",
      createError: "Не удалось создать задачу",
      tableTask: "Задача",
      tableStatus: "Статус",
      tablePriority: "Приоритет",
      tableDue: "Срок",
      deleteTask: "Удалить задачу",
      noMatches: "Нет задач под выбранные фильтры."
    },
    finances: {
      title: "Финансы",
      subtitle: "Доходы, расходы, категории и динамика трат в одном журнале.",
      addTransaction: "Добавить операцию",
      addTransactionTitle: "Добавить операцию",
      addTransactionDescription: "Запишите доход или расход с категорией, валютой и датой.",
      type: "Тип",
      amount: "Сумма",
      currency: "Валюта",
      transactionTitle: "Название",
      category: "Категория",
      uncategorized: "Без категории",
      date: "Дата",
      description: "Описание",
      saveTransaction: "Сохранить операцию",
      income: "Доходы",
      expenses: "Расходы",
      net: "Итог",
      expenseChart: "График расходов",
      noExpensesChart: "Пока нет расходов для графика.",
      categories: "Категории",
      categoryName: "Название категории",
      categoryPlaceholder: "Название категории: Продукты, Зарплата, Крипта",
      categoryColor: "Цвет категории",
      iconName: "иконка",
      createCategory: "Создать категорию",
      transactions: "Операции",
      loading: "Загружаю финансы...",
      loadError: "Не удалось загрузить финансы",
      createTransactionError: "Не удалось создать операцию",
      createCategoryError: "Не удалось создать категорию",
      tableTitle: "Название",
      tableType: "Тип",
      tableCategory: "Категория",
      tableDate: "Дата",
      tableAmount: "Сумма",
      status: "Статус",
      deleteTransaction: "Удалить операцию",
      noMatches: "Нет операций под выбранный фильтр.",
      accounts: "Счета",
      accountsSubtitle: "Банки, наличные, биржи и ручные счета.",
      addAccount: "Добавить счёт",
      editAccount: "Изменить счёт",
      saveAccount: "Сохранить счёт",
      accountName: "Название счёта",
      accountType: "Тип счёта",
      institution: "Банк/площадка",
      balance: "Баланс",
      active: "Активен",
      archived: "Скрыт",
      archiveAccount: "Скрыть счёт",
      sourceAccount: "Счёт-источник",
      targetAccount: "Счёт-получатель",
      bankImport: "Импорт банка",
      statement: "Выписка",
      chooseBank: "Выберите банк",
      chooseAccount: "Выберите счёт",
      uploadStatement: "Загрузить CSV/XLSX",
      fileAlreadyImported: "Файл уже импортировался",
      importPreview: "Предпросмотр импорта",
      newOperations: "Новые операции",
      duplicates: "Дубли",
      possibleTransfers: "Возможные переводы",
      importErrors: "Ошибки",
      internalTransfer: "Перевод между своими счетами",
      movements: "Перемещения",
      confirmImport: "Подтвердить импорт",
      skipDuplicates: "Пропустить дубли",
      requiresReview: "Требует проверки",
      willImport: "Будет импортировано",
      imported: "Импортировано",
      skippedDuplicates: "Пропущено дублей",
      mapping: "Соответствие колонок",
      noFile: "Выберите выписку, чтобы увидеть предпросмотр.",
      importSummary: "Итог импорта",
      privacyNote: "Файл парсится локально и не отправляется на сервер.",
      importHistory: "История импортов",
      tableAccount: "Счёт"
    },
    goals: {
      title: "Цели",
      subtitle: "Копилки, крупные покупки и долгосрочные планы.",
      newGoal: "Новая цель",
      createTitle: "Создать цель",
      createDescription: "Укажите сумму и срок, чтобы отслеживать прогресс.",
      formTitle: "Название",
      target: "Цель",
      current: "Сейчас",
      deadline: "Срок",
      description: "Описание",
      create: "Создать цель",
      allProgress: "Общий прогресс целей",
      activeCount: (count: number) => `Активных целей: ${count}`,
      loading: "Загружаю цели...",
      loadError: "Не удалось загрузить цели",
      createError: "Не удалось создать цель",
      deleteGoal: "Удалить цель",
      addProgress: "Пополнить",
      add: "Добавить",
      funded: "накоплено",
      empty: "Целей пока нет."
    },
    debts: {
      title: "Долги",
      subtitle: "Отслеживайте, кто должен вам и кому должны вы.",
      addDebt: "Добавить долг",
      addTitle: "Добавить долг",
      addDescription: "Сохраните сумму, срок и контекст до закрытия долга.",
      person: "Человек",
      amount: "Сумма",
      type: "Тип",
      dueDate: "Срок",
      description: "Описание",
      saveDebt: "Сохранить долг",
      owedToMe: "Мне должны",
      iOwe: "Я должен",
      loading: "Загружаю долги...",
      loadError: "Не удалось загрузить долги",
      createError: "Не удалось создать долг",
      close: "Закрыть",
      deleteDebt: "Удалить долг",
      empty: "Здесь пока пусто.",
      whoOwesMe: "Кто должен мне",
      whoIOwe: "Кому должен я"
    },
    subscriptions: {
      title: "Подписки",
      subtitle: "Регулярные списания и ближайшие даты платежей.",
      newSubscription: "Новая подписка",
      addTitle: "Добавить подписку",
      addDescription: "Отслеживайте следующий платеж и месячную нагрузку.",
      formTitle: "Название",
      amount: "Сумма",
      period: "Период",
      nextPayment: "Следующий платеж",
      category: "Категория",
      saveSubscription: "Сохранить подписку",
      monthlyLoad: "В месяц",
      active: "Активные",
      paused: "Пауза",
      list: "Список подписок",
      loading: "Загружаю подписки...",
      loadError: "Не удалось загрузить подписки",
      createError: "Не удалось создать подписку",
      tableTitle: "Название",
      tablePeriod: "Период",
      tableNextPayment: "Следующий платеж",
      tableAmount: "Сумма",
      tableStatus: "Статус",
      activeStatus: "Активна",
      pausedStatus: "Пауза",
      toggle: "Переключить подписку",
      deleteSubscription: "Удалить подписку",
      empty: "Подписок пока нет."
    },
    assets: {
      title: "Активы",
      subtitle: "Read-only трекер капитала: фиат, цели, долги, кошельки и биржи.",
      loading: "Загружаю активы...",
      loadError: "Не удалось загрузить активы",
      refreshBalances: "Обновить балансы",
      refreshError: "Не удалось обновить балансы",
      lastUpdated: "Последнее обновление",
      neverUpdated: "Балансы ещё не обновлялись",
      readOnlyOnly: "Только просмотр",
      readOnlyDescription: "TaskMoney не делает переводы, свапы, трейдинг или вывод средств.",
      tabs: {
        overview: "Overview",
        wallets: "Wallets",
        exchanges: "Exchanges",
        insights: "Insights"
      },
      cards: {
        total: "Общий капитал",
        fiat: "Фиат",
        walletCrypto: "Крипта на кошельках",
        exchangeCrypto: "Крипта на биржах",
        debts: "Долги",
        subscriptions: "Подписки",
        subscriptionsCaption: "Месячная нагрузка"
      },
      breakdown: "Распределение капитала",
      allBalances: "Все балансы",
      noBalances: "Добавьте кошелек или биржу и обновите балансы.",
      wallets: {
        title: "Кошельки",
        add: "Добавить кошелек",
        addTitle: "Добавить публичный адрес",
        addDescription: "Только публичный EVM-адрес. Seed phrase и private key здесь никогда не нужны.",
        label: "Название",
        address: "Публичный адрес",
        networks: "Сети",
        save: "Сохранить кошелек",
        refresh: "Обновить кошелек",
        delete: "Удалить кошелек",
        noPrivateKeys: "Никогда не вводите seed phrase или private key.",
        empty: "Кошельков пока нет.",
        invalidAddress: "Введите публичный EVM-адрес формата 0x..."
      },
      exchanges: {
        title: "Биржи",
        add: "Добавить биржу",
        addTitle: "Добавить read-only биржевой аккаунт",
        addDescription: "Для Bybit можно подключить реальный read-only API. Ключ и секрет хранятся только локально на этом устройстве.",
        provider: "Биржа",
        environment: "Окружение",
        label: "Название",
        apiKey: "API key",
        apiSecret: "API secret",
        apiKeyHint: "Название подключения",
        connectionPlaceholder: "Например: Bybit testnet",
        warning: "API key должен быть без прав торговли и вывода.",
        confirm: "Подтверждаю, что ключ только read-only",
        save: "Сохранить биржу",
        refresh: "Обновить биржу",
        delete: "Удалить биржу",
        empty: "Биржевых аккаунтов пока нет.",
        source: {
          live: "Live API",
          mock: "Mock",
          cached: "Кэш"
        },
      localSecretWarning: "Секрет хранится в локальной SQLite базе. Используйте отдельный read-only ключ без торговли и вывода."
      },
      table: {
        source: "Источник",
        asset: "Актив",
        network: "Сеть",
        amount: "Кол-во",
        value: "Стоимость",
        updated: "Обновлено",
        address: "Адрес",
        provider: "Провайдер",
        balances: "Балансы"
      },
      insights: {
        title: "Выводы",
        empty: "Пока мало данных для выводов.",
        cryptoShare: (percent: number) => `Крипта занимает ${percent}% от общего капитала.`,
        exchangeHeavy: "Основная часть криптоактивов находится на биржах.",
        walletHeavy: "Основная часть криптоактивов хранится на кошельках.",
        expensesGrowth: (percent: number) => `Расходы за месяц выросли на ${percent}%.`,
        subscriptionsBurn: (value: string) => `Подписки съедают ${value} в месяц.`,
        assetConcentration: (asset: string, percent: number) => `Есть риск концентрации: ${asset} занимает ${percent}% криптоактивов.`,
        staleBalances: "Балансы обновлялись более 24 часов назад.",
        debtDrag: (value: string) => `Долги уменьшают net worth на ${value}.`
      }
    },
    labels: {
      taskStatus: {
        all: "Все статусы",
        todo: "К выполнению",
        in_progress: "В работе",
        done: "Готово",
        cancelled: "Отменено"
      } satisfies Record<TaskStatus | "all", string>,
      taskPriority: {
        all: "Все приоритеты",
        low: "Низкий",
        medium: "Средний",
        high: "Высокий",
        urgent: "Срочно"
      } satisfies Record<TaskPriority | "all", string>,
      transactionType: {
        all: "Все операции",
        income: "Доход",
        expense: "Расход",
        transfer: "Перевод"
      } satisfies Record<TransactionType | "all", string>,
      accountType: {
        bank: "Банк",
        cash: "Наличные",
        exchange: "Биржа",
        wallet: "Кошелёк",
        manual: "Ручной"
      },
      debtType: {
        owes_me: "Мне должны",
        i_owe: "Я должен"
      } satisfies Record<DebtType, string>,
      debtStatus: {
        active: "Активен",
        closed: "Закрыт"
      } satisfies Record<DebtStatus, string>,
      billingPeriod: {
        monthly: "Ежемесячно",
        yearly: "Ежегодно",
        weekly: "Еженедельно"
      } satisfies Record<BillingPeriod, string>,
      cryptoNetwork: {
        ethereum: "Ethereum",
        bsc: "BSC",
        polygon: "Polygon",
        arbitrum: "Arbitrum",
        base: "Base"
      } satisfies Record<CryptoNetwork, string>,
      exchangeProvider: {
        binance: "Binance",
        bybit: "Bybit",
        okx: "OKX"
      } satisfies Record<ExchangeProvider, string>,
      exchangeEnvironment: {
        mainnet: "Mainnet",
        testnet: "Testnet"
      } satisfies Record<ExchangeEnvironment, string>,
      exchangeBalanceSource: {
        live: "Live API",
        mock: "Mock",
        cached: "Кэш"
      } satisfies Record<ExchangeBalanceSource, string>,
      netWorthBreakdown: {
        cash: "Фиатный баланс",
        goals: "Цели",
        wallet_crypto: "Кошельки",
        exchange_crypto: "Биржи",
        debts: "Долги",
        subscriptions: "Подписки"
      } satisfies Record<NetWorthBreakdownItem["key"], string>
    }
  },
  en: {
    app: {
      tagline: "Life dashboard",
      workspace: "TaskMoney workspace",
      workspaceSubtitle: "Tasks, cashflow, and commitments stay on this device.",
      offlineTitle: "Offline-first",
      offlineDescription: "Data is stored locally in SQLite on this device.",
      openMenu: "Open menu",
      closeMenu: "Close menu"
    },
    nav: {
      dashboard: "Dashboard",
      tasks: "Tasks",
      finances: "Finances",
      goals: "Goals",
      debts: "Debts",
      assets: "Assets",
      subscriptions: "Subscriptions"
    },
    controls: {
      language: "Language",
      displayCurrency: "Display currency",
      updateRates: "Update CBR rates",
      resetData: "Reset local data",
      exportJson: "Export JSON",
      importJson: "Import JSON",
      fallbackRates: "Fallback rates",
      fallbackRate: "Fallback rate",
      cbr: "CBR",
      actionFailed: "Action failed",
      currencyReadError: "Could not read local currency settings",
      sensitiveExportWarning: "Backup may contain read-only exchange API secrets. Export JSON?"
    },
    theme: {
      toggle: "Toggle theme",
      light: "Switch to light theme",
      dark: "Switch to dark theme"
    },
    common: {
      close: "Close",
      delete: "Delete",
      empty: "Nothing here yet.",
      noDate: "No date",
      noDueDate: "No due date",
      dateShort: "MMM d",
      dateTime: "MMM d, HH:mm",
      dateFull: "MMM d, yyyy"
    },
    dashboard: {
      title: "Dashboard",
      subtitle: "A compact read on tasks, cashflow, goals, and payments.",
      loading: "Loading dashboard...",
      error: "Failed to load dashboard",
      noData: "No dashboard data",
      fallbackRates: "fallback rates",
      cbr: "CBR",
      income: "Income",
      incomeCaption: "Recorded this month",
      expenses: "Expenses",
      expensesCaption: "Spent this month",
      balance: "Balance",
      balanceCaption: "Income minus expenses",
      overdue: "Overdue",
      overdueCaption: "Tasks need attention",
      netWorth: "Net worth",
      netWorthCaption: "Cash, goals, debts, and assets",
      transfers: "Transfers",
      transfersCaption: "Between your own accounts",
      dailyExpenses: "Daily expenses",
      noExpensesThisMonth: "No expenses this month",
      expenseCategories: "Expense categories",
      noCategoryData: "No category data yet",
      upcomingTasks: "Upcoming tasks",
      noUpcomingTasks: "No urgent tasks nearby",
      upcomingSubscriptions: "Upcoming subscriptions",
      noUpcomingPayments: "No upcoming payments in the next 30 days"
    },
    tasks: {
      title: "Tasks",
      activeCount: (count: number) => `${count} active commitments across your board.`,
      newTask: "New task",
      createTitle: "Create task",
      createDescription: "Add priority and due date so it appears in the right dashboard lane.",
      formTitle: "Title",
      description: "Description",
      status: "Status",
      priority: "Priority",
      dueDate: "Due date",
      create: "Create task",
      taskList: "Task list",
      loading: "Loading tasks...",
      loadError: "Failed to load tasks",
      createError: "Failed to create task",
      tableTask: "Task",
      tableStatus: "Status",
      tablePriority: "Priority",
      tableDue: "Due",
      deleteTask: "Delete task",
      noMatches: "No tasks match these filters."
    },
    finances: {
      title: "Finances",
      subtitle: "Income, expenses, categories, and spending rhythm in one ledger.",
      addTransaction: "Add transaction",
      addTransactionTitle: "Add transaction",
      addTransactionDescription: "Record income or expense with a category, currency, and date.",
      type: "Type",
      amount: "Amount",
      currency: "Currency",
      transactionTitle: "Title",
      category: "Category",
      uncategorized: "Uncategorized",
      date: "Date",
      description: "Description",
      saveTransaction: "Save transaction",
      income: "Income",
      expenses: "Expenses",
      net: "Net",
      expenseChart: "Expense chart",
      noExpensesChart: "No expenses to chart.",
      categories: "Categories",
      categoryName: "Category name",
      categoryPlaceholder: "Category name: Groceries, Salary, Crypto",
      categoryColor: "Category color",
      iconName: "icon name",
      createCategory: "Create category",
      transactions: "Transactions",
      loading: "Loading finances...",
      loadError: "Failed to load finances",
      createTransactionError: "Failed to create transaction",
      createCategoryError: "Failed to create category",
      tableTitle: "Title",
      tableType: "Type",
      tableCategory: "Category",
      tableDate: "Date",
      tableAmount: "Amount",
      status: "Status",
      deleteTransaction: "Delete transaction",
      noMatches: "No transactions match this filter.",
      accounts: "Accounts",
      accountsSubtitle: "Banks, cash, exchanges, and manual accounts.",
      addAccount: "Add account",
      editAccount: "Edit account",
      saveAccount: "Save account",
      accountName: "Account name",
      accountType: "Account type",
      institution: "Bank/platform",
      balance: "Balance",
      active: "Active",
      archived: "Hidden",
      archiveAccount: "Hide account",
      sourceAccount: "Source account",
      targetAccount: "Target account",
      bankImport: "Bank import",
      statement: "Statement",
      chooseBank: "Choose bank",
      chooseAccount: "Choose account",
      uploadStatement: "Upload CSV/XLSX",
      fileAlreadyImported: "File was already imported",
      importPreview: "Import preview",
      newOperations: "New operations",
      duplicates: "Duplicates",
      possibleTransfers: "Possible transfers",
      importErrors: "Errors",
      internalTransfer: "Transfer between own accounts",
      movements: "Transfers",
      confirmImport: "Confirm import",
      skipDuplicates: "Skip duplicates",
      requiresReview: "Needs review",
      willImport: "Will import",
      imported: "Imported",
      skippedDuplicates: "Skipped duplicates",
      mapping: "Column mapping",
      noFile: "Choose a statement to see preview.",
      importSummary: "Import summary",
      privacyNote: "The file is parsed locally and is not sent to a server.",
      importHistory: "Import history",
      tableAccount: "Account"
    },
    goals: {
      title: "Goals",
      subtitle: "Portfolio of savings targets and long-term moves.",
      newGoal: "New goal",
      createTitle: "Create goal",
      createDescription: "Set the target amount and deadline to track progress.",
      formTitle: "Title",
      target: "Target",
      current: "Current",
      deadline: "Deadline",
      description: "Description",
      create: "Create goal",
      allProgress: "All goals progress",
      activeCount: (count: number) => `${count} active goals`,
      loading: "Loading goals...",
      loadError: "Failed to load goals",
      createError: "Failed to create goal",
      deleteGoal: "Delete goal",
      addProgress: "Add",
      add: "Add",
      funded: "funded",
      empty: "No goals yet."
    },
    debts: {
      title: "Debts",
      subtitle: "Track who owes you and what you owe back.",
      addDebt: "Add debt",
      addTitle: "Add debt",
      addDescription: "Keep due dates and context visible until it is closed.",
      person: "Person",
      amount: "Amount",
      type: "Type",
      dueDate: "Due date",
      description: "Description",
      saveDebt: "Save debt",
      owedToMe: "Owed to me",
      iOwe: "I owe",
      loading: "Loading debts...",
      loadError: "Failed to load debts",
      createError: "Failed to create debt",
      close: "Close",
      deleteDebt: "Delete debt",
      empty: "Nothing here.",
      whoOwesMe: "Who owes me",
      whoIOwe: "Who I owe"
    },
    subscriptions: {
      title: "Subscriptions",
      subtitle: "Recurring charges and upcoming payment dates.",
      newSubscription: "New subscription",
      addTitle: "Add subscription",
      addDescription: "Track the next payment and normalize monthly cost.",
      formTitle: "Title",
      amount: "Amount",
      period: "Period",
      nextPayment: "Next payment",
      category: "Category",
      saveSubscription: "Save subscription",
      monthlyLoad: "Monthly load",
      active: "Active",
      paused: "Paused",
      list: "Subscription list",
      loading: "Loading subscriptions...",
      loadError: "Failed to load subscriptions",
      createError: "Failed to create subscription",
      tableTitle: "Title",
      tablePeriod: "Period",
      tableNextPayment: "Next payment",
      tableAmount: "Amount",
      tableStatus: "Status",
      activeStatus: "active",
      pausedStatus: "paused",
      toggle: "Toggle subscription",
      deleteSubscription: "Delete subscription",
      empty: "No subscriptions yet."
    },
    assets: {
      title: "Assets",
      subtitle: "Read-only net worth tracker for cash, goals, debts, wallets, and exchanges.",
      loading: "Loading assets...",
      loadError: "Failed to load assets",
      refreshBalances: "Refresh balances",
      refreshError: "Failed to refresh balances",
      lastUpdated: "Last updated",
      neverUpdated: "Balances have not been refreshed yet",
      readOnlyOnly: "Read-only only",
      readOnlyDescription: "TaskMoney never transfers, swaps, trades, or withdraws assets.",
      tabs: {
        overview: "Overview",
        wallets: "Wallets",
        exchanges: "Exchanges",
        insights: "Insights"
      },
      cards: {
        total: "Net worth",
        fiat: "Fiat",
        walletCrypto: "Wallet crypto",
        exchangeCrypto: "Exchange crypto",
        debts: "Debts",
        subscriptions: "Subscriptions",
        subscriptionsCaption: "Monthly load"
      },
      breakdown: "Asset breakdown",
      allBalances: "All balances",
      noBalances: "Add a wallet or exchange and refresh balances.",
      wallets: {
        title: "Wallets",
        add: "Add wallet",
        addTitle: "Add public address",
        addDescription: "Public EVM address only. Seed phrase and private key are never needed here.",
        label: "Label",
        address: "Public address",
        networks: "Networks",
        save: "Save wallet",
        refresh: "Refresh wallet",
        delete: "Delete wallet",
        noPrivateKeys: "Never enter a seed phrase or private key.",
        empty: "No wallets yet.",
        invalidAddress: "Enter a public EVM address starting with 0x..."
      },
      exchanges: {
        title: "Exchanges",
        add: "Add exchange",
        addTitle: "Add read-only exchange account",
        addDescription: "Bybit can use a real read-only API. Key and secret are stored only locally on this device.",
        provider: "Exchange",
        environment: "Environment",
        label: "Label",
        apiKey: "API key",
        apiSecret: "API secret",
        apiKeyHint: "Connection name",
        connectionPlaceholder: "Example: Bybit testnet",
        warning: "API key must not have trading or withdrawal permissions.",
        confirm: "I confirm this key is read-only",
        save: "Save exchange",
        refresh: "Refresh exchange",
        delete: "Delete exchange",
        empty: "No exchange accounts yet.",
        source: {
          live: "Live API",
          mock: "Mock",
          cached: "Cached"
        },
      localSecretWarning: "The secret is stored in the local SQLite database. Use a separate read-only key without trading or withdrawals."
      },
      table: {
        source: "Source",
        asset: "Asset",
        network: "Network",
        amount: "Amount",
        value: "Value",
        updated: "Updated",
        address: "Address",
        provider: "Provider",
        balances: "Balances"
      },
      insights: {
        title: "Insights",
        empty: "Not enough data for insights yet.",
        cryptoShare: (percent: number) => `Crypto is ${percent}% of total net worth.`,
        exchangeHeavy: "Most crypto assets are held on exchanges.",
        walletHeavy: "Most crypto assets are held in wallets.",
        expensesGrowth: (percent: number) => `Monthly expenses grew by ${percent}%.`,
        subscriptionsBurn: (value: string) => `Subscriptions consume ${value} per month.`,
        assetConcentration: (asset: string, percent: number) => `Concentration risk: ${asset} is ${percent}% of crypto assets.`,
        staleBalances: "Balances were refreshed more than 24 hours ago.",
        debtDrag: (value: string) => `Debts reduce net worth by ${value}.`
      }
    },
    labels: {
      taskStatus: {
        all: "all statuses",
        todo: "todo",
        in_progress: "in progress",
        done: "done",
        cancelled: "cancelled"
      } satisfies Record<TaskStatus | "all", string>,
      taskPriority: {
        all: "all priorities",
        low: "low",
        medium: "medium",
        high: "high",
        urgent: "urgent"
      } satisfies Record<TaskPriority | "all", string>,
      transactionType: {
        all: "all",
        income: "income",
        expense: "expense",
        transfer: "transfer"
      } satisfies Record<TransactionType | "all", string>,
      accountType: {
        bank: "Bank",
        cash: "Cash",
        exchange: "Exchange",
        wallet: "Wallet",
        manual: "Manual"
      },
      debtType: {
        owes_me: "owes me",
        i_owe: "I owe"
      } satisfies Record<DebtType, string>,
      debtStatus: {
        active: "active",
        closed: "closed"
      } satisfies Record<DebtStatus, string>,
      billingPeriod: {
        monthly: "monthly",
        yearly: "yearly",
        weekly: "weekly"
      } satisfies Record<BillingPeriod, string>,
      cryptoNetwork: {
        ethereum: "Ethereum",
        bsc: "BSC",
        polygon: "Polygon",
        arbitrum: "Arbitrum",
        base: "Base"
      } satisfies Record<CryptoNetwork, string>,
      exchangeProvider: {
        binance: "Binance",
        bybit: "Bybit",
        okx: "OKX"
      } satisfies Record<ExchangeProvider, string>,
      exchangeEnvironment: {
        mainnet: "Mainnet",
        testnet: "Testnet"
      } satisfies Record<ExchangeEnvironment, string>,
      exchangeBalanceSource: {
        live: "Live API",
        mock: "Mock",
        cached: "Cached"
      } satisfies Record<ExchangeBalanceSource, string>,
      netWorthBreakdown: {
        cash: "Cash balance",
        goals: "Goals",
        wallet_crypto: "Wallets",
        exchange_crypto: "Exchanges",
        debts: "Debts",
        subscriptions: "Subscriptions"
      } satisfies Record<NetWorthBreakdownItem["key"], string>
    }
  }
} as const;

type Dictionary = (typeof dictionaries)[Language];

type LanguageContextValue = {
  dateLocale: typeof ru | typeof enUS;
  language: Language;
  moneyLocale: "ru-RU" | "en-US";
  setLanguage: (language: Language) => void;
  t: Dictionary;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function isLanguage(value: string | null): value is Language {
  return value === "ru" || value === "en";
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>("ru");

  useEffect(() => {
    getStoredSetting(LANGUAGE_KEY).then((saved) => {
      if (isLanguage(saved)) {
        setLanguageState(saved);
      }
    });
  }, []);

  const setLanguage = (nextLanguage: Language) => {
    setLanguageState(nextLanguage);
    void setStoredSetting(LANGUAGE_KEY, nextLanguage);
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      dateLocale: language === "ru" ? ru : enUS,
      language,
      moneyLocale: language === "ru" ? "ru-RU" : "en-US",
      setLanguage,
      t: dictionaries[language]
    }),
    [language]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useI18n must be used inside LanguageProvider");
  }
  return context;
}
