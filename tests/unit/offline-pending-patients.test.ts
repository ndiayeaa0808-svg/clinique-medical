import { describe, expect, it } from "vitest";

import {
  filterPendingOfflinePatients,
  listPendingOfflinePatients,
  pendingPatientMatchesTerm,
} from "@/lib/offline/pending-patients";

describe("patients hors ligne", () => {
  it("extrait les patients des opérations de guichet et de création de dossier", () => {
    const patients = listPendingOfflinePatients([
      {
        id: "q1",
        operation: "guichet_check_in",
        createdAt: 1000,
        entries: [
          ["firstName", "Awa"],
          ["lastName", "Diop"],
          ["phone", "77 123 45 67"],
          ["email", "awa@example.com"],
          ["patientType", "permanent"],
        ],
      },
      {
        id: "q2",
        operation: "create_patient",
        createdAt: 2000,
        status: "blocked",
        lastError: "Doublon détecté",
        entries: [
          ["firstName", "Moussa"],
          ["lastName", "Fall"],
          ["phone", ""],
        ],
      },
      {
        id: "q3",
        operation: "book_appointment",
        createdAt: 3000,
        entries: [
          ["firstName", "Ignoré"],
          ["lastName", "Patient"],
        ],
      },
      {
        id: "q4",
        operation: "create_patient",
        createdAt: 500,
        status: "syncing",
        entries: [
          ["firstName", "Fatou"],
          ["lastName", "Sow"],
        ],
      },
    ]);

    expect(patients.map((patient) => patient.id)).toEqual(["q2", "q1", "q4"]);
    expect(patients[0]).toMatchObject({
      fullName: "Moussa Fall",
      source: "create",
      status: "blocked",
      error: "Doublon détecté",
      phone: null,
    });
    expect(patients[1]).toMatchObject({
      fullName: "Awa Diop",
      source: "check_in",
      status: "pending",
      phone: "77 123 45 67",
      email: "awa@example.com",
      patientType: "permanent",
    });
    expect(patients[2]).toMatchObject({
      fullName: "Fatou Sow",
      status: "syncing",
    });
  });

  it("retombe sur un libellé neutre si le nom est absent", () => {
    const [patient] = listPendingOfflinePatients([
      {
        id: "q1",
        operation: "create_patient",
        createdAt: 1000,
        entries: [["firstName", "   "]],
      },
    ]);

    expect(patient.fullName).toBe("Patient sans nom");
  });

  it("filtre les patients par nom, téléphone ou email sans tenir compte des accents", () => {
    const patients = listPendingOfflinePatients([
      {
        id: "q1",
        operation: "guichet_check_in",
        createdAt: 1000,
        entries: [
          ["firstName", "Aïda"],
          ["lastName", "Ndiaye"],
          ["phone", "77 000 11 22"],
        ],
      },
      {
        id: "q2",
        operation: "create_patient",
        createdAt: 2000,
        entries: [
          ["firstName", "Cheikh"],
          ["lastName", "Ba"],
          ["email", "cheikh@example.com"],
        ],
      },
    ]);

    expect(filterPendingOfflinePatients(patients, "aida").map((p) => p.id)).toEqual(["q1"]);
    expect(filterPendingOfflinePatients(patients, "NDIAYE").map((p) => p.id)).toEqual(["q1"]);
    expect(filterPendingOfflinePatients(patients, "11 22").map((p) => p.id)).toEqual(["q1"]);
    expect(filterPendingOfflinePatients(patients, "cheikh@example").map((p) => p.id)).toEqual([
      "q2",
    ]);
    expect(filterPendingOfflinePatients(patients, "inconnu")).toEqual([]);
    expect(filterPendingOfflinePatients(patients, "   ")).toHaveLength(2);
    expect(pendingPatientMatchesTerm(patients[1], "77 000")).toBe(true);
    expect(pendingPatientMatchesTerm(patients[0], "77 000")).toBe(false);
  });

  it("retourne une liste vide sans entrée patient", () => {
    expect(listPendingOfflinePatients([])).toEqual([]);
  });
});
