export const OFFLINE_DB_NAME = "clinique-medicale-offline";
export const OFFLINE_DB_VERSION = 1;

export const OFFLINE_STORES = {
  queue: "queue",
  uploads: "uploads",
  keys: "keys",
  meta: "meta",
} as const;

export type OfflineStoreName = (typeof OFFLINE_STORES)[keyof typeof OFFLINE_STORES];

const STORE_DEFINITIONS: { name: OfflineStoreName; keyPath: string; indexes?: { name: string; keyPath: string }[] }[] = [
  { name: OFFLINE_STORES.queue, keyPath: "id", indexes: [{ name: "createdAt", keyPath: "createdAt" }] },
  { name: OFFLINE_STORES.uploads, keyPath: "id", indexes: [{ name: "createdAt", keyPath: "createdAt" }] },
  { name: OFFLINE_STORES.keys, keyPath: "scope" },
  { name: OFFLINE_STORES.meta, keyPath: "key" },
];

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Erreur IndexedDB"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Transaction IndexedDB échouée"));
    transaction.onabort = () => reject(transaction.error ?? new Error("Transaction IndexedDB annulée"));
  });
}

export function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const definition of STORE_DEFINITIONS) {
          if (!db.objectStoreNames.contains(definition.name)) {
            const store = db.createObjectStore(definition.name, { keyPath: definition.keyPath });
            for (const index of definition.indexes ?? []) {
              store.createIndex(index.name, index.keyPath, { unique: false });
            }
          }
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function idbGetAll<T>(store: OfflineStoreName): Promise<T[]> {
  const db = await openOfflineDb();
  if (!db) {
    return [];
  }
  try {
    const transaction = db.transaction(store, "readonly");
    const result = await requestToPromise(transaction.objectStore(store).getAll());
    await transactionDone(transaction).catch(() => undefined);
    return result as T[];
  } catch {
    return [];
  }
}

export async function idbGet<T>(store: OfflineStoreName, key: IDBValidKey): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) {
    return null;
  }
  try {
    const transaction = db.transaction(store, "readonly");
    const result = await requestToPromise(transaction.objectStore(store).get(key));
    await transactionDone(transaction).catch(() => undefined);
    return (result as T | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function idbPut<T>(store: OfflineStoreName, value: T): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) {
    return false;
  }
  try {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).put(value);
    await transactionDone(transaction);
    return true;
  } catch {
    return false;
  }
}

export async function idbDelete(store: OfflineStoreName, key: IDBValidKey): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) {
    return false;
  }
  try {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).delete(key);
    await transactionDone(transaction);
    return true;
  } catch {
    return false;
  }
}

export async function idbClear(store: OfflineStoreName): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) {
    return false;
  }
  try {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).clear();
    await transactionDone(transaction);
    return true;
  } catch {
    return false;
  }
}
