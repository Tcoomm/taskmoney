import type { LocalData } from "@/lib/local-data";

export type SqlParam = string | number | boolean | null;

export type SqlCommand = {
  sql: string;
  params?: SqlParam[];
};

export type StorageBackend = {
  isAvailable(): boolean;
  initialize(): Promise<void>;
  readState(): Promise<LocalData | null>;
  writeState(data: LocalData): Promise<void>;
  resetState(data: LocalData): Promise<void>;
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
};
