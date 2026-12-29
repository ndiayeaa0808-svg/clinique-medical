import { purgeAllCrypto } from "@/lib/offline/crypto";
import { wipeOfflineUploads } from "@/lib/offline/files";
import { resetSyncJournal } from "@/lib/offline/journal";
import { resetOfflinePending } from "@/lib/offline/pending";
import { clearOfflineQueue, wipeOfflineQueueStorage } from "@/lib/offline/queue";
import { clearOfflineScope } from "@/lib/offline/scope";
import { clearOfflineTickets } from "@/lib/offline/tickets";

/**
 * Supprime toutes les données locales hors ligne : file d'actions, fichiers en
 * attente, clés de chiffrement, journal de synchronisation et périmètre de
 * session. Appelé à la déconnexion et quand un autre utilisateur se connecte.
 */
export async function purgeOfflineLocalData(options: { keepScope?: boolean } = {}): Promise<void> {
  clearOfflineQueue();
  await wipeOfflineQueueStorage();
  await wipeOfflineUploads();
  await purgeAllCrypto();
  resetSyncJournal();
  resetOfflinePending();
  clearOfflineTickets();
  if (!options.keepScope) {
    clearOfflineScope();
  }
}
