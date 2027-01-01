export const OFFLINE_DB_NAME = "clinique-medicale-offline";
export const OFFLINE_DB_VERSION = 4;

export const OFFLINE_STORES = {
  queue: "queue",
  tickets: "tickets",
  uploads: "uploads",
  uploadFiles: "uploadFiles",
  keys: "keys",
  meta: "meta",
  hospitalizationWorkspace: "hospitalizationWorkspace",
} as const;

export type OfflineStoreName = (typeof OFFLINE_STORES)[keyof typeof OFFLINE_STORES];

export type IdbWriteOperation =
  | { store: OfflineStoreName; op: "put"; value: unknown }
  | { store: OfflineStoreName; op: "delete"; key: IDBValidKey }
  | { store: OfflineStoreName; op: "clear" };

const STORE_DEFINITIONS: {
  name: OfflineStoreName;
  keyPath: string;
  indexes?: { name: string; keyPath: string }[];
}[] = [
  { name: OFFLINE_STORES.queue, keyPath: "id", indexes: [{ name: "createdAt", keyPath: "createdAt" }] },
  {
    name: OFFLINE_STORES.tickets,
    keyPath: "id",
    indexes: [{ name: "createdAt", keyPath: "createdAt" }],
  },
  {
    name: OFFLINE_STORES.uploads,
    keyPath: "id",
    indexes: [{ name: "createdAt", keyPath: "createdAt" }],
  },
  { name: OFFLINE_STORES.uploadFiles, keyPath: "id" },
  { name: OFFLINE_STORES.keys, keyPath: "scope" },
  { name: OFFLINE_STORES.meta, keyPath: "key" },
  {
    name: OFFLINE_STORES.hospitalizationWorkspace,
    keyPath: "key",
    indexes: [{ name: "updatedAt", keyPath: "updatedAt" }],
  },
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

function migrateInlineUploadFiles(transaction: IDBTransaction) {
  if (
    !transaction.objectStoreNames.contains(OFFLINE_STORES.uploads) ||
    !transaction.objectStoreNames.contains(OFFLINE_STORES.uploadFiles)
  ) {
    return;
  }
  const uploadsStore = transaction.objectStore(OFFLINE_STORES.uploads);
  const filesStore = transaction.objectStore(OFFLINE_STORES.uploadFiles);
  const cursorRequest = uploadsStore.openCursor();
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (!cursor) {
      return;
    }
    const value = cursor.value as Record<string, unknown> | null;
    if (
      value &&
      typeof value === "object" &&
      typeof value.id === "string" &&
      (value.fileCipher !== undefined || value.fileRaw !== undefined || value.fileIv !== undefined)
    ) {
      filesStore.put({
        id: value.id,
        scope: typeof value.scope === "string" ? value.scope : "default",
        fileIv: value.fileIv,
        fileCipher: value.fileCipher,
        fileRaw: value.fileRaw,
      });
      const metadata: Record<string, unknown> = { ...value };
      delete metadata.fileIv;
      delete metadata.fileCipher;
      delete metadata.fileRaw;
      cursor.update(metadata);
    }
    cursor.continue();
  };
}

export function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }
  let promise: Promise<IDBDatabase | null> | null = null;
  promise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(db);
    };
    const release = (db: IDBDatabase | null) => {
      if (dbPromise === promise) {
        dbPromise = null;
      }
      finish(db);
    };
    try {
      const request = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        for (const definition of STORE_DEFINITIONS) {
          if (!db.objectStoreNames.contains(definition.name)) {
            const store = db.createObjectStore(definition.name, { keyPath: definition.keyPath });
            for (const index of definition.indexes ?? []) {
              store.createIndex(index.name, index.keyPath, { unique: false });
            }
          }
        }
        const transaction = request.transaction;
        if (transaction && event.oldVersion > 0 && event.oldVersion < 2) {
          migrateInlineUploadFiles(transaction);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const handleClose = () => {
          if (dbPromise === promise) {
            dbPromise = null;
          }
        };
        db.onversionchange = () => {
          db.close();
          handleClose();
        };
        db.onclose = handleClose;
        finish(db);
      };
      request.onerror = () => release(null);
      request.onblocked = () => release(null);
    } catch {
      release(null);
    }
  });
  dbPromise = promise;
  return promise;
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

/**
 * Exécute plusieurs écritures (éventuellement sur plusieurs stores) dans une
 * seule transaction : un seul commit disque pour toute l'opération.
 */
export async function idbWriteBatch(writes: IdbWriteOperation[]): Promise<boolean> {
  if (writes.length === 0) {
    return true;
  }
  const db = await openOfflineDb();
  if (!db) {
    return false;
  }
  try {
    const stores = [...new Set(writes.map((write) => write.store))];
    const transaction = db.transaction(stores, "readwrite");
    for (const write of writes) {
      const store = transaction.objectStore(write.store);
      if (write.op === "put") {
        store.put(write.value);
      } else if (write.op === "delete") {
        store.delete(write.key);
      } else {
        store.clear();
      }
    }
    await transactionDone(transaction);
    return true;
  } catch {
    return false;
  }
}
