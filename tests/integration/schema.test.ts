import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { databaseUrl, hasDatabase } from "./helpers";

const describeIfDatabase = hasDatabase ? describe : describe.skip;

const REQUIRED_FUNCTIONS = [
  "assign_role",
  "book_appointment",
  "cancel_my_appointment",
  "ensure_patient_profile",
  "get_available_slots",
  "is_admin",
  "is_staff",
  "current_patient_id",
  "current_doctor_id",
  "admit_hospitalization",
  "add_hospitalization_charge",
  "discharge_hospitalization",
  "cancel_hospitalization",
  "sync_hospitalization",
];

describeIfDatabase("Schéma Supabase — structure et sécurité", () => {
  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
    application_name: "clinique-medicale-integration",
  });

  beforeAll(async () => {
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  it("applique les migrations suivies", async () => {
    const result = await client.query(
      "select count(*)::int as total from supabase_migrations.schema_migrations",
    );
    expect(result.rows[0].total).toBeGreaterThanOrEqual(14);
  });

  it("active la RLS sur toutes les tables public", async () => {
    const result = await client.query(`
      select count(*)::int as total, count(*) filter (where c.relrowsecurity)::int as enabled
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
    `);
    expect(result.rows[0].total).toBeGreaterThan(0);
    expect(result.rows[0].enabled).toBe(result.rows[0].total);
  });

  it("déclare les fonctions clés", async () => {
    const result = await client.query(
      "select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'",
    );
    const names = new Set(result.rows.map((row) => row.proname));
    const missing = REQUIRED_FUNCTIONS.filter((name) => !names.has(name));
    expect(missing).toEqual([]);
  });

  it("protège le journal d'audit en append-only", async () => {
    const result = await client.query(`
      select count(*)::int as total
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = 'audit_logs'
        and t.tgname = 'audit_logs_immutable' and not t.tgisinternal
    `);
    expect(result.rows[0].total).toBeGreaterThan(0);
  });

  it("fige le search_path des fonctions SECURITY DEFINER", async () => {
    const result = await client.query(`
      select p.proname as name, p.proconfig as config
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef = true
    `);
    const missing = result.rows
      .filter(
        (row) => !(row.config ?? []).some((entry: string) => entry.startsWith("search_path=")),
      )
      .map((row) => row.name);
    expect(missing).toEqual([]);
  });

  it("conserve le bucket des documents médicaux privé", async () => {
    const result = await client.query(
      "select public from storage.buckets where id = 'medical-documents'",
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].public).toBe(false);
  });
});
