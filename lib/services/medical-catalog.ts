import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { LabExamCatalogRow, MedicationCatalogRow } from "@/types/database";

export async function getActiveMedicationCatalog(): Promise<MedicationCatalogRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("medication_catalog")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
}

export async function getActiveLabExamCatalog(): Promise<LabExamCatalogRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("lab_exam_catalog")
    .select("*")
    .eq("is_active", true)
    .order("category", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
}

export async function getAdminMedicationCatalog(): Promise<MedicationCatalogRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("medication_catalog")
    .select("*")
    .order("name", { ascending: true })
    .order("dosage", { ascending: true });

  return data ?? [];
}

export async function getAdminLabExamCatalog(): Promise<LabExamCatalogRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("lab_exam_catalog")
    .select("*")
    .order("category", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
}
