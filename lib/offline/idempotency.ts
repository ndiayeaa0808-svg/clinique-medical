import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

type DbError = { code?: string } | null;
type DbResult<T = unknown> = { data?: T; error: DbError };

type IdempotencyRow = {
  status?: string;
  result?: unknown;
  created_at?: string;
};

type IdempotencyTable = {
  insert(values: Record<string, unknown>): PromiseLike<DbResult>;
  select(columns: string): {
    eq(
      column: string,
      value: string,
    ): {
      maybeSingle(): PromiseLike<DbResult<IdempotencyRow | null>>;
    };
  };
  update(values: Record<string, unknown>): {
    eq(column: string, value: string): PromiseLike<DbResult>;
  };
  delete(): {
    eq(
      column: string,
      value: string,
    ): PromiseLike<DbResult> & {
      lt(column: string, value: string): PromiseLike<DbResult>;
    };
  };
};

const STALE_PROCESSING_MS = 60_000;

function getTable(): IdempotencyTable | null {
  try {
    const admin = createAdminClient() as unknown as {
      from(table: string): IdempotencyTable;
    };
    return admin.from("offline_sync_requests");
  } catch {
    return null;
  }
}

function isTableMissing(error: DbError): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

function isStoredResult(value: unknown): value is { ok: boolean; retryable?: boolean } {
  return Boolean(value) && typeof value === "object" && "ok" in (value as object);
}

function isRetryableFailure(result: { ok: boolean; retryable?: boolean }): boolean {
  return result.ok === false && result.retryable === true;
}

async function forgetRequest(table: IdempotencyTable, requestId: string): Promise<void> {
  try {
    await table.delete().eq("id", requestId);
  } catch {
    // Best effort : si la ligne reste bloquée, le prochain essai la reprendra
    // ou renverra une erreur temporaire, sans perdre l'opération côté client.
  }
}

/**
 * Exécute une action de réception au plus une fois par identifiant de requête.
 * En cas d'infrastructure d'idempotence indisponible, l'action est exécutée
 * normalement pour ne jamais bloquer un enregistrement utilisateur.
 */
export async function runIdempotentOfflineOperation<T extends { ok: boolean }>(input: {
  requestId: string | null;
  operation: string;
  execute: () => Promise<T>;
}): Promise<T> {
  const table = input.requestId ? getTable() : null;
  if (!table || !input.requestId) {
    return input.execute();
  }
  const requestId = input.requestId;

  async function handle(allowReclaim: boolean): Promise<T | { duplicateInProgress: true } | { unavailable: true }> {
    const { error: insertError } = await table!.insert({
      id: requestId,
      operation: input.operation,
      status: "processing",
    });

    if (!insertError) {
      try {
        const result = await input.execute();
        if (isRetryableFailure(result)) {
          // Un échec transitoire ne doit jamais être mémorisé : sinon chaque
          // nouvel essai recevrait indéfiniment la même réponse en cache.
          await forgetRequest(table!, requestId);
          return result;
        }
        await table!
          .update({
            status: "completed",
            result,
            completed_at: new Date().toISOString(),
          })
          .eq("id", requestId);
        return result;
      } catch (error) {
        await table!.delete().eq("id", requestId);
        throw error;
      }
    }

    if (insertError.code === "23505") {
      const { data: row } = await table!
        .select("status,result,created_at")
        .eq("id", requestId)
        .maybeSingle();

      if (row?.status === "completed" && isStoredResult(row.result)) {
        if (isRetryableFailure(row.result)) {
          await forgetRequest(table!, requestId);
          return handle(false);
        }
        return row.result as T;
      }

      if (allowReclaim && row?.status === "processing" && row.created_at) {
        const createdAt = Date.parse(row.created_at);
        if (Number.isFinite(createdAt) && Date.now() - createdAt > STALE_PROCESSING_MS) {
          const cutoff = new Date(Date.now() - STALE_PROCESSING_MS).toISOString();
          const { error: deleteError } = await table!
            .delete()
            .eq("id", requestId)
            .lt("created_at", cutoff);
          if (!deleteError) {
            return handle(false);
          }
        }
      }

      return { duplicateInProgress: true };
    }

    if (isTableMissing(insertError)) {
      return { unavailable: true };
    }

    return { unavailable: true };
  }

  const outcome = await handle(true);
  if ("duplicateInProgress" in outcome) {
    return {
      ok: false,
      retryable: true,
      error: "Synchronisation déjà en cours. Nouvel essai automatique.",
    } as unknown as T;
  }
  if ("unavailable" in outcome) {
    return input.execute();
  }
  return outcome;
}
