import { idbClear, idbGet, idbPut, OFFLINE_STORES, isIndexedDbAvailable } from "@/lib/offline/idb";

/**
 * Coffre de chiffrement local.
 *
 * Les clés AES-GCM 256 sont générées par le navigateur en mode NON EXPORTABLE
 * (`extractable = false`) puis stockées dans IndexedDB : elles ne peuvent pas
 * être extraites en clair par un script. Les enregistrements sensibles (données
 * médicales, financières, identité patient, fichiers) sont chiffrés avant
 * écriture et déchiffrés uniquement en mémoire pour l'utilisateur de la session
 * courante. Les clés sont supprimées à la déconnexion / révocation.
 *
 * Environnements sans WebCrypto ou sans IndexedDB (tests, navigateurs très
 * anciens) : repli explicite en clair, jamais utilisé sur un navigateur
 * moderne en HTTPS.
 */

export type EncryptedEnvelope = {
  v: 1;
  alg: "AES-GCM";
  iv: number[];
  data: string;
};

export type PlainEnvelope = {
  v: 0;
  data: unknown;
};

export type Envelope = EncryptedEnvelope | PlainEnvelope;

type StoredKeyRecord = {
  scope: string;
  key: CryptoKey;
  createdAt: number;
};

function subtleAvailable(): boolean {
  try {
    return (
      typeof crypto !== "undefined" &&
      typeof crypto.subtle !== "undefined" &&
      typeof crypto.subtle.encrypt === "function"
    );
  } catch {
    return false;
  }
}

function canEncrypt(): boolean {
  return subtleAvailable() && isIndexedDbAvailable();
}

const BASE64_CHUNK_SIZE = 0x8000;

function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
    const slice = bytes.subarray(offset, offset + BASE64_CHUNK_SIZE);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(""));
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

const keyCache = new Map<string, CryptoKey>();
const keyLoads = new Map<string, Promise<CryptoKey | null>>();
let cryptoGeneration = 0;
const scopeGenerations = new Map<string, number>();

function keyGeneration(scope: string): string {
  return `${cryptoGeneration}:${scopeGenerations.get(scope) ?? 0}`;
}

async function getKey(scope: string, create: boolean): Promise<CryptoKey | null> {
  const cached = keyCache.get(scope);
  if (cached) {
    return cached;
  }
  const inFlight = keyLoads.get(scope);
  if (inFlight) {
    return inFlight;
  }
  const generation = keyGeneration(scope);
  const isStale = () => generation !== keyGeneration(scope);
  const load = (async () => {
    const record = await idbGet<StoredKeyRecord>(OFFLINE_STORES.keys, scope);
    if (isStale()) {
      return null;
    }
    if (record?.key) {
      keyCache.set(scope, record.key);
      return record.key;
    }
    if (!create) {
      return null;
    }
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
      "encrypt",
      "decrypt",
    ]);
    if (isStale()) {
      return null;
    }
    const saved = await idbPut<StoredKeyRecord>(OFFLINE_STORES.keys, {
      scope,
      key,
      createdAt: Date.now(),
    });
    if (isStale()) {
      return null;
    }
    if (!saved) {
      throw new Error("Impossible de conserver la clé de chiffrement locale.");
    }
    keyCache.set(scope, key);
    return key;
  })();
  keyLoads.set(scope, load);
  try {
    return await load;
  } finally {
    if (keyLoads.get(scope) === load) {
      keyLoads.delete(scope);
    }
  }
}

export async function encryptJson(scope: string, value: unknown): Promise<Envelope> {
  if (!canEncrypt()) {
    // Repli en clair uniquement pour les environnements sans IndexedDB
    // (tests unitaires / navigateurs très anciens sans stockage structuré).
    if (isIndexedDbAvailable()) {
      throw new Error("Chiffrement local indisponible sur cet appareil.");
    }
    return { v: 0, data: value };
  }
  try {
    const key = await getKey(scope, true);
    if (!key) {
      throw new Error("Clé de chiffrement locale introuvable.");
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(JSON.stringify(value));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
    return {
      v: 1,
      alg: "AES-GCM",
      iv: Array.from(iv),
      data: bytesToBase64(new Uint8Array(cipher)),
    };
  } catch (error) {
    console.error("[offline] chiffrement des données locales impossible", error);
    throw new Error("Chiffrement local impossible : aucune donnée sensible n'a été enregistrée en clair.");
  }
}

export async function decryptJson<T>(scope: string, envelope: Envelope | null | undefined): Promise<T | null> {
  if (!envelope || typeof envelope !== "object") {
    return null;
  }
  if (envelope.v === 0) {
    return (envelope.data as T) ?? null;
  }
  if (envelope.v !== 1) {
    return null;
  }
  if (!canEncrypt()) {
    return null;
  }
  try {
    const key = await getKey(scope, false);
    if (!key) {
      return null;
    }
    const bytes = base64ToBytes(envelope.data);
    const iv = new Uint8Array(envelope.iv);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      bytes as unknown as BufferSource,
    );
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}

export async function encryptBytes(scope: string, bytes: ArrayBuffer): Promise<{ iv: number[]; data: ArrayBuffer } | null> {
  if (!canEncrypt()) {
    if (isIndexedDbAvailable()) {
      throw new Error("Chiffrement local indisponible sur cet appareil.");
    }
    return null;
  }
  try {
    const key = await getKey(scope, true);
    if (!key) {
      throw new Error("Clé de chiffrement locale introuvable.");
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
    return { iv: Array.from(iv), data: cipher };
  } catch (error) {
    console.error("[offline] chiffrement du fichier local impossible", error);
    throw new Error("Chiffrement local impossible : le fichier n'a pas été enregistré en clair.");
  }
}

export async function decryptBytes(
  scope: string,
  ivValues: number[],
  cipher: ArrayBuffer,
): Promise<ArrayBuffer | null> {
  if (!canEncrypt()) {
    return null;
  }
  try {
    const key = await getKey(scope, false);
    if (!key) {
      return null;
    }
    const iv = new Uint8Array(ivValues);
    return await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
  } catch {
    return null;
  }
}

export async function purgeCryptoScope(scope: string): Promise<void> {
  scopeGenerations.set(scope, (scopeGenerations.get(scope) ?? 0) + 1);
  keyCache.delete(scope);
  try {
    const { idbDelete } = await import("@/lib/offline/idb");
    await idbDelete(OFFLINE_STORES.keys, scope);
  } catch {
    // ignore
  }
}

export async function purgeAllCrypto(): Promise<void> {
  cryptoGeneration += 1;
  keyCache.clear();
  if (!isIndexedDbAvailable()) {
    return;
  }
  try {
    await idbClear(OFFLINE_STORES.keys);
  } catch {
    // ignore
  }
}
