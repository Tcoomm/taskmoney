import { createEmptyData, type LocalData } from "@/lib/local-data";
import { readLegacyState } from "@/lib/storage/legacy-migration";
import { indexedDbStorage } from "@/lib/storage/indexeddb";
import { sqliteStorage } from "@/lib/storage/sqlite";
import type { StorageBackend } from "@/lib/storage/types";

let memoryState: LocalData | null = null;
const memorySettings = new Map<string, string>();
let activeBackend: StorageBackend | null = null;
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

  activeBackend = sqliteStorage.isAvailable() ? sqliteStorage : indexedDbStorage.isAvailable() ? indexedDbStorage : null;

  if (!activeBackend) {
    memoryState = memoryState ?? createEmptyData();
    initialized = true;
    return;
  }

  await activeBackend.initialize();
  const migrationCompleted = await activeBackend.getSetting("legacy_migration_completed");
  if (migrationCompleted !== "true") {
    const [currentState, legacyState] = await Promise.all([activeBackend.readState(), readLegacyState()]);
    if (!hasMeaningfulData(currentState) && legacyState) {
      await activeBackend.writeState(legacyState);
    }
    await activeBackend.setSetting("legacy_migration_completed", "true");
    await activeBackend.setSetting("legacy_migration_completed_at", new Date().toISOString());
  }
  initialized = true;
}

export async function readStoredState(): Promise<LocalData | null> {
  await ensureInitialized();
  if (!activeBackend) {
    return memoryState;
  }
  return activeBackend.readState();
}

export async function writeStoredState(data: LocalData): Promise<void> {
  await ensureInitialized();
  if (!activeBackend) {
    memoryState = data;
    return;
  }
  await activeBackend.writeState(data);
}

export async function resetStoredState(data: LocalData): Promise<void> {
  await ensureInitialized();
  if (!activeBackend) {
    memoryState = data;
    return;
  }
  await activeBackend.resetState(data);
}

export async function isSqliteAvailable() {
  return sqliteStorage.isAvailable();
}

export async function getStoredSetting(key: string) {
  await ensureInitialized();
  if (!activeBackend) {
    return memorySettings.get(key) ?? null;
  }
  return activeBackend.getSetting(key);
}

export async function setStoredSetting(key: string, value: string) {
  await ensureInitialized();
  if (!activeBackend) {
    memorySettings.set(key, value);
    return;
  }
  await activeBackend.setSetting(key, value);
}
