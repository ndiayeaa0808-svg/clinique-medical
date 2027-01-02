import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  PatientsResults,
  type ReceptionPatientListItem,
} from "@/components/reception/patients-results";
import {
  enqueueOfflineReceptionAction,
  refreshOfflineQueueFromStorage,
  removeOfflineQueueEntry,
} from "@/lib/offline/queue";

const SERVER_PATIENTS: ReceptionPatientListItem[] = [
  {
    id: "p1",
    first_name: "Awa",
    last_name: "Diop",
    patient_number: "PAT-2026-000010",
    phone: "77 111 22 33",
    email: null,
    created_at: "2026-01-10T10:00:00+00:00",
  },
];

describe("liste des patients hors ligne", () => {
  beforeEach(() => {
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
  });

  it("affiche les patients enregistrés hors ligne puis les retire après synchronisation", async () => {
    const entry = enqueueOfflineReceptionAction({
      operation: "create_patient",
      entries: [
        ["firstName", "Moussa"],
        ["lastName", "Fall"],
        ["phone", "77 444 55 66"],
      ],
    });

    render(<PatientsResults patients={SERVER_PATIENTS} term="" />);

    expect(screen.getByText(/2 dossiers/i)).toBeInTheDocument();
    expect(screen.getByText(/dont 1 enregistré hors ligne/i)).toBeInTheDocument();
    expect(screen.getByText("Moussa Fall")).toBeInTheDocument();
    expect(screen.getByText("Hors ligne")).toBeInTheDocument();
    expect(screen.getByText(/Dossier créé hors ligne · 77 444 55 66/i)).toBeInTheDocument();
    expect(screen.getByText("Awa Diop")).toBeInTheDocument();

    act(() => {
      removeOfflineQueueEntry(entry.id);
    });

    await waitFor(() => {
      expect(screen.queryByText("Moussa Fall")).not.toBeInTheDocument();
    });
    expect(screen.getByText(/1 dossier/i)).toBeInTheDocument();
  });

  it("filtre les patients hors ligne avec le terme de recherche courant", () => {
    enqueueOfflineReceptionAction({
      operation: "guichet_check_in",
      entries: [
        ["firstName", "Aïda"],
        ["lastName", "Ndiaye"],
      ],
    });
    enqueueOfflineReceptionAction({
      operation: "create_patient",
      entries: [
        ["firstName", "Cheikh"],
        ["lastName", "Ba"],
      ],
    });

    render(<PatientsResults patients={[]} term="aida" />);

    expect(screen.getByText("Aïda Ndiaye")).toBeInTheDocument();
    expect(screen.queryByText("Cheikh Ba")).not.toBeInTheDocument();
    expect(screen.getByText(/Résultats pour « aida »/i)).toBeInTheDocument();
  });

  it("affiche l'état bloqué avec le message d'erreur", () => {
    const entry = enqueueOfflineReceptionAction({
      operation: "create_patient",
      entries: [
        ["firstName", "Fatou"],
        ["lastName", "Sow"],
      ],
    });
    const storageKey = "clinique-medicale:offline-reception-queue:v1";
    const queue = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
    queue[0].status = "blocked";
    queue[0].lastError = "Patient déjà existant";
    window.localStorage.setItem(storageKey, JSON.stringify(queue));
    refreshOfflineQueueFromStorage();

    render(<PatientsResults patients={[]} term="fatou" />);

    expect(entry.id).toBeTruthy();
    expect(screen.getByText("Fatou Sow")).toBeInTheDocument();
    expect(screen.getByText("Conflit")).toBeInTheDocument();
    expect(screen.getByText("Patient déjà existant")).toBeInTheDocument();
  });
});
