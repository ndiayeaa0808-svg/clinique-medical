const JOURNAL_STORAGE_KEY = "clinique-medicale:offline-journal:v1";

export type SyncJournalState = {
  lastAttemptAt: number | null;
  lastSuccessAt: number | null;
  lastError: string | null;
  lastSyncedCount: number;
  lastRejectedCount: number;
  totalSynced: number;
  totalRejected: number;
  syncing: boolean;
};

const EMPTY_JOURNAL: SyncJournalState = {
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastError: null,
  lastSyncedCount: 0,
  lastRejectedCount: 0,
  totalSynced: 0,
  totalRejected: 0,
  syncing: false,
};

let state: SyncJournalState = { ...EMPTY_JOURNAL };
let loaded = false;
const listeners = new Set<() => void>();

function persist() {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function emit() {
  listeners.forEach((listener) => listener());
}

function loadJournal(): SyncJournalState {
  if (loaded) {
    return state;
  }
  loaded = true;
  if (typeof window === "undefined") {
    return state;
  }
  try {
    const raw = window.localStorage.getItem(JOURNAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncJournalState>;
      state = { ...EMPTY_JOURNAL, ...parsed, syncing: false };
    }
  } catch {
    state = { ...EMPTY_JOURNAL };
  }
  return state;
}

export function getSyncJournal(): SyncJournalState {
  return loadJournal();
}

export function getSyncJournalServerSnapshot(): SyncJournalState {
  return EMPTY_JOURNAL;
}

export function subscribeSyncJournal(listener: () => void): () => void {
  loadJournal();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function update(patch: Partial<SyncJournalState>) {
  loadJournal();
  state = { ...state, ...patch };
  persist();
  emit();
}

export function setSyncStarted() {
  update({ syncing: true, lastAttemptAt: Date.now(), lastError: null, lastSyncedCount: 0, lastRejectedCount: 0 });
}

export function setSyncFinished(result: {
  synced: number;
  rejected: number;
  errors: string[];
  pending: number;
}) {
  loadJournal();
  const now = Date.now();
  const hasErrors = result.errors.length > 0 || result.rejected > 0;
  update({
    syncing: false,
    lastSuccessAt: result.synced > 0 ? now : state.lastSuccessAt,
    lastSyncedCount: result.synced,
    lastRejectedCount: result.rejected,
    totalSynced: state.totalSynced + result.synced,
    totalRejected: state.totalRejected + result.rejected,
    lastError: hasErrors ? (result.errors[0] ?? "Opération refusée par le serveur.") : null,
  });
}

export function setSyncError(message: string | null) {
  update({ syncing: false, lastError: message });
}

export function resetSyncJournal() {
  state = { ...EMPTY_JOURNAL };
  loaded = true;
  persist();
  emit();
}
