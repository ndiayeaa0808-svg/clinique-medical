import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = {
  id: string;
  operation?: string;
  status?: string;
  result?: unknown;
  created_at?: string;
  completed_at?: string;
};

const holder = vi.hoisted(() => ({ table: null as unknown as FakeTable }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => holder.table }),
}));

class FakeTable {
  rows = new Map<string, Row>();

  insert(values: Row) {
    if (this.rows.has(values.id)) {
      return Promise.resolve({ error: { code: "23505" } });
    }
    this.rows.set(values.id, {
      ...values,
      created_at: values.created_at ?? new Date().toISOString(),
    });
    return Promise.resolve({ error: null });
  }

  select() {
    return {
      eq: (_column: string, value: string) => ({
        maybeSingle: () => {
          const row = this.rows.get(value);
          return Promise.resolve({ data: row ? { ...row } : null, error: null });
        },
      }),
    };
  }

  update(values: Partial<Row>) {
    return {
      eq: (_column: string, value: string) => {
        const row = this.rows.get(value);
        if (row) {
          Object.assign(row, values);
        }
        return Promise.resolve({ error: null });
      },
    };
  }

  delete() {
    return {
      eq: (_column: string, value: string) => {
        this.rows.delete(value);
        const promise = Promise.resolve({ error: null }) as Promise<{ error: null }> & {
          lt: (column: string, cutoff: string) => Promise<{ error: null }>;
        };
        promise.lt = (_column: string, cutoff: string) => {
          for (const [id, row] of this.rows) {
            if (row.created_at && row.created_at < cutoff) {
              this.rows.delete(id);
            }
          }
          return Promise.resolve({ error: null });
        };
        return promise;
      },
    };
  }
}

import { runIdempotentOfflineOperation } from "@/lib/offline/idempotency";

describe("idempotence des actions hors ligne", () => {
  beforeEach(() => {
    holder.table = new FakeTable();
  });

  it("mémorise un succès et ne réexécute pas l'action au second envoi", async () => {
    const execute = vi.fn(async () => ({ ok: true, redirectTo: "/reception?cree=1" }));

    const first = await runIdempotentOfflineOperation({
      requestId: "req-succes-0001",
      operation: "create_patient",
      execute,
    });
    const second = await runIdempotentOfflineOperation({
      requestId: "req-succes-0001",
      operation: "create_patient",
      execute,
    });

    expect(first.ok).toBe(true);
    expect(second).toEqual(first);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(holder.table.rows.get("req-succes-0001")?.status).toBe("completed");
  });

  it("ne mémorise jamais un échec temporaire afin de permettre le nouvel essai", async () => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, retryable: true, error: "Connexion perdue." })
      .mockResolvedValueOnce({ ok: true });

    const failed = await runIdempotentOfflineOperation({
      requestId: "req-retry-0001",
      operation: "record_payment",
      execute,
    });
    expect(failed).toMatchObject({ ok: false, retryable: true });
    expect(holder.table.rows.has("req-retry-0001")).toBe(false);

    const retried = await runIdempotentOfflineOperation({
      requestId: "req-retry-0001",
      operation: "record_payment",
      execute,
    });
    expect(retried).toEqual({ ok: true });
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("ignore un ancien résultat en cache qui était un échec temporaire", async () => {
    holder.table.rows.set("req-legacy-0001", {
      id: "req-legacy-0001",
      operation: "quick_pay",
      status: "completed",
      result: { ok: false, retryable: true, error: "Ancien échec." },
      created_at: new Date().toISOString(),
    });
    const execute = vi.fn(async () => ({ ok: true }));

    const result = await runIdempotentOfflineOperation({
      requestId: "req-legacy-0001",
      operation: "quick_pay",
      execute,
    });

    expect(result).toEqual({ ok: true });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("mémorise un refus métier définitif pour ne pas le rejouer", async () => {
    const execute = vi.fn(async () => ({
      ok: false,
      retryable: false,
      error: "Montant invalide.",
    }));

    await runIdempotentOfflineOperation({
      requestId: "req-refus-0001",
      operation: "record_payment",
      execute,
    });
    const second = await runIdempotentOfflineOperation({
      requestId: "req-refus-0001",
      operation: "record_payment",
      execute,
    });

    expect(second).toMatchObject({ ok: false, retryable: false, error: "Montant invalide." });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("libère la réservation si l'action lève une exception", async () => {
    const execute = vi
      .fn()
      .mockRejectedValueOnce(new Error("panne"))
      .mockResolvedValueOnce({ ok: true });

    await expect(
      runIdempotentOfflineOperation({
        requestId: "req-erreur-0001",
        operation: "create_patient",
        execute,
      }),
    ).rejects.toThrow("panne");
    expect(holder.table.rows.has("req-erreur-0001")).toBe(false);

    const retried = await runIdempotentOfflineOperation({
      requestId: "req-erreur-0001",
      operation: "create_patient",
      execute,
    });
    expect(retried).toEqual({ ok: true });
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("renvoie une erreur temporaire sans exécuter si une requête identique est en cours", async () => {
    holder.table.rows.set("req-encours-0001", {
      id: "req-encours-0001",
      operation: "create_patient",
      status: "processing",
      created_at: new Date().toISOString(),
    });
    const execute = vi.fn(async () => ({ ok: true }));

    const result = await runIdempotentOfflineOperation({
      requestId: "req-encours-0001",
      operation: "create_patient",
      execute,
    });

    expect(result).toMatchObject({ ok: false, retryable: true });
    expect(execute).not.toHaveBeenCalled();
  });
});
