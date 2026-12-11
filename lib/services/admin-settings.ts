import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { ClinicHourRow, ClinicSettingsRow } from "@/types/database";

export async function getClinicSettingsForAdmin(): Promise<ClinicSettingsRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clinic_settings")
    .select(
      "id, clinic_id, name, legal_name, address, city, country, phone, email, timezone, currency, logo_url, primary_color, updated_at, pin_updated_at",
    )
    .limit(1)
    .maybeSingle();

  return data ?? null;
}

export async function getClinicPinState(): Promise<{
  configured: boolean;
  updatedAt: string | null;
}> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clinic_settings")
    .select("pin_hash, pin_updated_at")
    .limit(1)
    .maybeSingle();

  return {
    configured: Boolean(data?.pin_hash),
    updatedAt: data?.pin_updated_at ?? null,
  };
}

export async function getClinicHoursForAdmin(): Promise<ClinicHourRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clinic_hours")
    .select("*")
    .order("day_of_week", { ascending: true });

  return data ?? [];
}
