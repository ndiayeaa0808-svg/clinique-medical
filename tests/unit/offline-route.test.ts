import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  session: { user: { id: "user-1" }, profile: { id: "user-1", clinic_id: "clinic-a" } } as unknown,
  run: vi.fn(async ({ execute }: { execute: () => Promise<unknown> }) => execute()),
  execute: vi.fn(async (): Promise<Record<string, unknown>> => ({ ok: true })),
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionContext: async () => state.session,
}));
vi.mock("@/lib/offline/idempotency", () => ({
  runIdempotentOfflineOperation: state.run,
}));
vi.mock("@/lib/offline/server-execute", () => ({
  executeOfflineOperation: state.execute,
}));

import { POST } from "@/app/api/offline/reception/route";

function request(body: unknown): Request {
  return new Request("http://localhost/api/offline/reception", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("route de synchronisation hors ligne", () => {
  beforeEach(() => {
    state.session = { user: { id: "user-1" }, profile: { id: "user-1", clinic_id: "clinic-a" } };
    state.run.mockClear();
    state.execute.mockClear();
    state.execute.mockResolvedValue({ ok: true });
  });

  it("refuse sans session avec une erreur temporaire pour conserver la file", async () => {
    state.session = null;
    const response = await POST(
      request({
        operation: "create_patient",
        entries: [["firstName", "Awa"]],
        requestId: "req-route-0001",
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(401);
    expect(payload).toMatchObject({ ok: false, retryable: true });
    expect(payload.error).toContain("Session expir");
    expect(state.run).not.toHaveBeenCalled();
    expect(state.execute).not.toHaveBeenCalled();
  });

  it("exécute l'action pour une session authentifiée", async () => {
    state.execute.mockResolvedValue({ ok: true, redirectTo: "/reception?cree=1" });
    const response = await POST(
      request({
        operation: "create_patient",
        entries: [["firstName", "Awa"]],
        requestId: "req-route-0002",
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({ ok: true, redirectTo: "/reception?cree=1" });
    expect(state.run).toHaveBeenCalledTimes(1);
    expect(state.execute).toHaveBeenCalledWith("create_patient", [["firstName", "Awa"]]);
  });

  it("refuse une opération inconnue sans exécution", async () => {
    const response = await POST(
      request({ operation: "set_clinic_pin", entries: [], requestId: "req-route-0003" }),
    );

    expect(response.status).toBe(400);
    expect(state.execute).not.toHaveBeenCalled();
  });
});
