let offlinePendingCount = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function incrementOfflinePending(): void {
  offlinePendingCount += 1;
  emit();
}

export function resetOfflinePending(): void {
  if (offlinePendingCount === 0) {
    return;
  }
  offlinePendingCount = 0;
  emit();
}

export function getOfflinePendingCount(): number {
  return offlinePendingCount;
}

export function subscribeOfflinePending(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
