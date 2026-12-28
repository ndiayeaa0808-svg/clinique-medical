import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VersionedOfflineForm } from "@/components/medical/versioned-offline-form";
import {
  clearDraftSnapshot,
  readDraftSnapshot,
  saveDraftSnapshot,
} from "@/lib/medical/draft-snapshot";
import { loadOfflineQueue, refreshOfflineQueueFromStorage } from "@/lib/offline/queue";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/medecin/consultations/c1",
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value,
  });
}

describe("résolution explicite des conflits de consultation", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    refreshOfflineQueueFromStorage();
    setOnline(false);
    router.push.mockReset();
    router.replace.mockReset();
    router.refresh.mockReset();
  });

  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    refreshOfflineQueueFromStorage();
    clearDraftSnapshot("consultation", "c1");
    setOnline(true);
  });

  it("compare les deux versions et rejoue la saisie locale avec la version serveur", async () => {
    saveDraftSnapshot("consultation", "c1", "save_consultation", [
      ["consultationId", "c1"],
      ["expectedVersion", "1"],
      ["chiefComplaint", "Fièvre locale"],
      ["diagnosisSummary", "Paludisme simple"],
    ]);

    const user = userEvent.setup();
    render(
      <VersionedOfflineForm
        operation="save_consultation"
        recordId="c1"
        expectedVersion={1}
        serverVersion={3}
        serverFields={[
          { name: "chiefComplaint", label: "Motif de consultation", value: "Toux serveur" },
          {
            name: "diagnosisSummary",
            label: "Synthèse diagnostique",
            value: "Paludisme simple",
          },
        ]}
        conflict={{
          entity: "consultation",
          id: "c1",
          expectedVersion: 1,
          currentVersion: 3,
          message: "Conflit de version",
          operation: "save_consultation",
        }}
      >
        <input name="consultationId" type="hidden" defaultValue="c1" />
        <label htmlFor="chiefComplaint">Motif</label>
        <input id="chiefComplaint" name="chiefComplaint" defaultValue="Toux serveur" />
        <input name="diagnosisSummary" type="hidden" defaultValue="Paludisme simple" />
        <button type="submit">Enregistrer le brouillon</button>
      </VersionedOfflineForm>,
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Conflit de version");
    expect(alert).toHaveTextContent("Fièvre locale");
    expect(alert).toHaveTextContent("Toux serveur");
    const diverging = alert.querySelector('[data-conflict-field="chiefComplaint"]');
    expect(diverging?.getAttribute("data-differs")).toBe("1");
    const identical = alert.querySelector('[data-conflict-field="diagnosisSummary"]');
    expect(identical?.getAttribute("data-differs")).toBe("0");

    await user.click(screen.getByRole("button", { name: "Conserver ma saisie" }));

    await waitFor(() => {
      expect((screen.getByLabelText("Motif") as HTMLInputElement).value).toBe("Fièvre locale");
    });

    await waitFor(() => {
      const queued = loadOfflineQueue();
      expect(queued).toHaveLength(1);
      expect(queued[0]?.operation).toBe("save_consultation");
      const entries = new Map(queued[0]?.entries ?? []);
      expect(entries.get("expectedVersion")).toBe("3");
      expect(entries.get("chiefComplaint")).toBe("Fièvre locale");
      expect(entries.get("diagnosisSummary")).toBe("Paludisme simple");
    });
  });

  it("abandonne l'action bloquée et recharge la version serveur", async () => {
    saveDraftSnapshot("consultation", "c1", "save_consultation", [
      ["chiefComplaint", "Fièvre locale"],
    ]);
    const user = userEvent.setup();
    render(
      <VersionedOfflineForm
        operation="save_consultation"
        recordId="c1"
        expectedVersion={1}
        serverVersion={2}
        serverFields={[
          { name: "chiefComplaint", label: "Motif de consultation", value: "Toux serveur" },
        ]}
        conflict={{
          entity: "consultation",
          id: "c1",
          expectedVersion: 1,
          currentVersion: 2,
          message: "Conflit de version",
          operation: "save_consultation",
        }}
      >
        <input name="chiefComplaint" defaultValue="Toux serveur" />
        <button type="submit">Enregistrer</button>
      </VersionedOfflineForm>,
    );

    await user.click(await screen.findByRole("button", { name: "Utiliser la version serveur" }));

    expect(readDraftSnapshot("consultation", "c1")).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/medecin/consultations/c1");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("n'affiche pas un conflit destiné à une autre action", async () => {
    render(
      <VersionedOfflineForm
        operation="save_consultation"
        recordId="c1"
        expectedVersion={1}
        serverVersion={2}
        serverFields={[]}
        conflict={{
          entity: "consultation",
          id: "c1",
          expectedVersion: 1,
          currentVersion: 2,
          message: "Conflit de version",
          operation: "finalize_consultation",
        }}
      >
        <button type="submit">Enregistrer</button>
      </VersionedOfflineForm>,
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
