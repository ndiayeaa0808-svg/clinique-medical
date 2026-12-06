import { beforeAll, describe, expect, it } from "vitest";

import { hasSupabase, isDenied, rest, signIn, type DemoSession } from "./helpers";

const describeIfSupabase = hasSupabase ? describe : describe.skip;

describeIfSupabase("RLS — isolation des données par rôle", () => {
  const sessions: Record<"patient" | "reception" | "doctor" | "admin", DemoSession> = {} as never;
  let patientUid = "";
  let patientId: string | undefined;

  beforeAll(async () => {
    const [patient, reception, doctor, admin] = await Promise.all([
      signIn("patient@demo.clinique"),
      signIn("reception@demo.clinique"),
      signIn("medecin@demo.clinique"),
      signIn("admin@demo.clinique"),
    ]);
    Object.assign(sessions, { patient, reception, doctor, admin });
    patientUid = patient.user.id;

    const rows = await rest(patient.access_token, "patients", "select=id,profile_id");
    patientId = rows.rows[0]?.id as string | undefined;
  });

  describe("anonyme", () => {
    it("ne lit aucun profil", async () => {
      expect(isDenied(await rest(null, "profiles"))).toBe(true);
    });

    it("ne lit aucun patient", async () => {
      expect(isDenied(await rest(null, "patients"))).toBe(true);
    });

    it("ne lit aucune consultation", async () => {
      expect(isDenied(await rest(null, "medical_consultations"))).toBe(true);
    });

    it("ne lit aucun audit", async () => {
      expect(isDenied(await rest(null, "audit_logs"))).toBe(true);
    });

    it("ne lit aucun paiement", async () => {
      expect(isDenied(await rest(null, "payments"))).toBe(true);
    });
  });

  describe("patient", () => {
    it("ne lit que son propre profil", async () => {
      const result = await rest(sessions.patient.access_token, "profiles", "select=id");
      expect(result.status).toBe(200);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].id).toBe(patientUid);
    });

    it("ne lit que son propre dossier patient", async () => {
      const result = await rest(sessions.patient.access_token, "patients", "select=id,profile_id");
      expect(result.status).toBe(200);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].profile_id).toBe(patientUid);
    });

    it("n'accède pas au journal d'audit", async () => {
      expect(isDenied(await rest(sessions.patient.access_token, "audit_logs"))).toBe(true);
    });

    it("n'accède pas à la file d'emails", async () => {
      expect(isDenied(await rest(sessions.patient.access_token, "notification_outbox"))).toBe(true);
    });

    it("ne lit que ses consultations finalisées ou amendées", async () => {
      const result = await rest(
        sessions.patient.access_token,
        "medical_consultations",
        "select=patient_id,status",
      );
      expect(result.status).toBe(200);
      for (const row of result.rows) {
        expect(row.patient_id).toBe(patientId);
        expect(["finalized", "amended"]).toContain(row.status);
      }
    });

    it("ne lit que ses propres paiements", async () => {
      const result = await rest(sessions.patient.access_token, "payments", "select=patient_id");
      expect(result.status).toBe(200);
      for (const row of result.rows) {
        expect(row.patient_id).toBe(patientId);
      }
    });
  });

  describe("réception", () => {
    it("n'accède pas aux consultations médicales", async () => {
      expect(isDenied(await rest(sessions.reception.access_token, "medical_consultations"))).toBe(
        true,
      );
    });

    it("n'accède pas aux notes médicales", async () => {
      expect(isDenied(await rest(sessions.reception.access_token, "medical_notes"))).toBe(true);
    });

    it("n'accède pas aux diagnostics", async () => {
      expect(isDenied(await rest(sessions.reception.access_token, "diagnoses"))).toBe(true);
    });

    it("n'accède pas au journal d'audit", async () => {
      expect(isDenied(await rest(sessions.reception.access_token, "audit_logs"))).toBe(true);
    });
  });

  describe("médecin", () => {
    it("n'accède pas au journal d'audit", async () => {
      expect(isDenied(await rest(sessions.doctor.access_token, "audit_logs"))).toBe(true);
    });
  });

  describe("administrateur", () => {
    it("accède au journal d'audit", async () => {
      const result = await rest(sessions.admin.access_token, "audit_logs", "select=id&limit=1");
      expect(result.status).toBe(200);
    });
  });
});
