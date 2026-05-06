import { createEmptyData, type LocalData } from "@/lib/local-data";
import { readLegacyState } from "@/lib/storage/legacy-migration";
import { sqliteStorage } from "@/lib/storage/sqlite";

let memoryState: LocalData | null = null;
const memorySettings = new Map<string, string>();
let initialized = false;

function hasMeaningfulData(state: LocalData | null) {
  if (!state) return false;
  return Boolean(
    state.tasks.length ||
      state.categories.length ||
      state.transactions.length ||
      state.goals.length ||
      state.debts.length ||
      state.subscriptions.length ||
      state.cryptoWallets.length ||
      state.exchangeAccounts.length ||
      state.bankImports?.length ||
      state.bankTransactions?.length
  );
}

async function ensureInitialized() {
  if (initialized) return;

  if (!sqliteStorage.isAvailable()) {
    memoryState = memoryState ?? createEmptyData();
    initialized = true;
    return;
  }

  await sqliteStorage.initialize();
  const migrationCompleted = await sqliteStorage.getSetting("legacy_migration_completed");
  if (migrationCompleted !== "true") {
    const [currentState, legacyState] = await Promise.all([sqliteStorage.readState(), readLegacyState()]);
    if (!hasMeaningfulData(currentState) && legacyState) {
      await sqliteStorage.writeState(legacyState);
    }
    await sqliteStorage.setSetting("legacy_migration_completed", "true");
    await sqliteStorage.setSetting("legacy_migration_completed_at", new Date().toISOString());
  }
  initialized = true;
}

export async function readStoredState(): Promise<LocalData | null> {
  await ensureInitialized();
  if (!sqliteStorage.isAvailable()) {
    return memoryState;
  }
  return sqliteStorage.readState();
}

export async function writeStoredState(data: LocalData): Promise<void> {
  await ensureInitialized();
  if (!sqliteStorage.isAvailable()) {
    memoryState = data;
    return;
  }
  await sqliteStorage.writeState(data);
}

export async function resetStoredState(data: LocalData): Promise<void> {
  await ensureInitialized();
  if (!sqliteStorage.isAvailable()) {
    memoryState = data;
    return;
  }
  await sqliteStorage.resetState(data);
}

export async function isSqliteAvailable() {
  return sqliteStorage.isAvailable();
}

export async function getStoredSetting(key: string) {
  await ensureInitialized();
  if (!sqliteStorage.isAvailable()) {
    return memorySettings.get(key) ?? null;
  }
  return sqliteStorage.getSetting(key);
}

export async function setStoredSetting(key: string, value: string) {
  await ensureInitialized();
  if (!sqliteStorage.isAvailable()) {
    memorySettings.set(key, value);
    return;
  }
  await sqliteStorage.setSetting(key, value);
}
