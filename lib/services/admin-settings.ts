import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { ClinicHourRow, ClinicSettingsRow } from "@/types/database";

export async function getClinicSettingsForAdmin(): Promise<ClinicSettingsRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("clinic_settings").select("*").limit(1).maybeSingle();

  return data ?? null;
}

export async function getClinicHoursForAdmin(): Promise<ClinicHourRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clinic_hours")
    .select("*")
    .order("day_of_week", { ascending: true });

  return data ?? [];
}
