import type { LocalData } from "@/lib/local-data";

const LEGACY_DB_NAME = "taskmoney-offline";
const LEGACY_DB_VERSION = 1;
const LEGACY_STORE_NAME = "state";
const LEGACY_STATE_ID = "taskmoney";

function openLegacyDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);

  return new Promise((resolve) => {
    const request = indexedDB.open(LEGACY_DB_NAME, LEGACY_DB_VERSION);
    request.onupgradeneeded = () => {
      request.transaction?.abort();
      resolve(null);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

async function readLegacyIndexedDb(): Promise<LocalData | null> {
  const db = await openLegacyDatabase();
  if (!db || !db.objectStoreNames.contains(LEGACY_STORE_NAME)) return null;

  return new Promise((resolve) => {
    const transaction = db.transaction(LEGACY_STORE_NAME, "readonly");
    const store = transaction.objectStore(LEGACY_STORE_NAME);
    const request = store.get(LEGACY_STATE_ID);

    request.onsuccess = () => resolve((request.result?.data as LocalData | undefined) ?? null);
    request.onerror = () => resolve(null);
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

function readLegacyLocalStorage(): LocalData | null {
  if (typeof window === "undefined") return null;
  const keys = ["taskmoney", "taskmoney-state", "taskmoney-local-data"];
  for (const key of keys) {
    const raw = window.localStorage.getItem(key);
    if (!raw) continue;
    try {
      return JSON.parse(raw) as LocalData;
    } catch {
      // Keep looking; old experiments used a few different keys.
    }
  }
  return null;
}

export async function readLegacyState(): Promise<LocalData | null> {
  return (await readLegacyIndexedDb()) ?? readLegacyLocalStorage();
}
