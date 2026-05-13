import type { LocalData } from "@/lib/local-data";
import type { StorageBackend } from "@/lib/storage/types";

const DB_NAME = "taskmoney-mobile-storage";
const DB_VERSION = 1;
const STATE_STORE = "state";
const SETTINGS_STORE = "settings";
const STATE_KEY = "local-data";

function hasIndexedDb() {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

async function openDatabase() {
  if (!hasIndexedDb()) throw new Error("IndexedDB is not available in this runtime.");
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STATE_STORE)) database.createObjectStore(STATE_STORE);
      if (!database.objectStoreNames.contains(SETTINGS_STORE)) database.createObjectStore(SETTINGS_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open IndexedDB storage."));
  });
}

async function readValue<T>(storeName: string, key: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(storeName, "readonly");
    return (await requestToPromise(transaction.objectStore(storeName).get(key))) as T | undefined;
  } finally {
    database.close();
  }
}

async function writeValue(storeName: string, key: string, value: unknown) {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB write failed"));
      transaction.objectStore(storeName).put(value, key);
    });
  } finally {
    database.close();
  }
}

export const indexedDbStorage: StorageBackend = {
  isAvailable: hasIndexedDb,
  async initialize() {
    const database = await openDatabase();
    database.close();
  },
  async readState() {
    return (await readValue<LocalData>(STATE_STORE, STATE_KEY)) ?? null;
  },
  async writeState(data) {
    await writeValue(STATE_STORE, STATE_KEY, data);
  },
  async resetState(data) {
    await writeValue(STATE_STORE, STATE_KEY, data);
  },
  async getSetting(key) {
    return (await readValue<string>(SETTINGS_STORE, key)) ?? null;
  },
  async setSetting(key, value) {
    await writeValue(SETTINGS_STORE, key, value);
  }
};
