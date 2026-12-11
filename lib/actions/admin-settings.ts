"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  clinicHourSchema,
  clinicPinResetSchema,
  clinicPinSetSchema,
  clinicSettingsSchema,
} from "@/lib/validations/admin-settings";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function redirectWithSuccess(path: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("maj", "1");
  redirect(`${target.pathname}${target.search}`);
}

async function requireAdminOrError(redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes("settings.update")) {
    redirectWithError(redirectTo, "Permission insuffisante pour modifier les paramètres.");
  }
  return session;
}

function revalidateSettings() {
  for (const path of [
    "/admin",
    "/admin/parametres",
    "/admin/horaires",
    "/",
    "/contact",
    "/rendez-vous",
    "/services",
    "/specialites",
    "/equipe",
    "/tarifs",
    "/mentions-legales",
    "/confidentialite",
    "/cgu",
  ]) {
    revalidatePath(path);
  }
}

export async function updateClinicSettingsFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/parametres";
  const parsed = clinicSettingsSchema.safeParse({
    clinicId: read(formData, "clinicId"),
    name: read(formData, "name"),
    legalName: read(formData, "legalName"),
    address: read(formData, "address"),
    city: read(formData, "city"),
    country: read(formData, "country"),
    phone: read(formData, "phone"),
    email: read(formData, "email"),
    timezone: read(formData, "timezone"),
    currency: read(formData, "currency"),
    logoUrl: read(formData, "logoUrl"),
    primaryColor: read(formData, "primaryColor"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requireAdminOrError(redirectTo);

  if (!session.profile.clinic_id) {
    redirectWithError(redirectTo, "Votre compte n'est rattaché à aucune clinique.");
  }

  const values = {
    clinic_id: session.profile.clinic_id,
    name: parsed.data.name,
    legal_name: parsed.data.legalName ? parsed.data.legalName : null,
    address: parsed.data.address ? parsed.data.address : null,
    city: parsed.data.city,
    country: parsed.data.country,
    phone: parsed.data.phone ? parsed.data.phone : null,
    email: parsed.data.email ? parsed.data.email : null,
    timezone: parsed.data.timezone,
    currency: parsed.data.currency,
    logo_url: parsed.data.logoUrl ? parsed.data.logoUrl : null,
    primary_color: parsed.data.primaryColor ? parsed.data.primaryColor.toLowerCase() : null,
    updated_at: new Date().toISOString(),
  };

  const supabase = await createClient();
  const { data, error } = parsed.data.clinicId
    ? await supabase
        .from("clinic_settings")
        .update(values)
        .eq("id", parsed.data.clinicId)
        .select("id")
        .maybeSingle()
    : await supabase.from("clinic_settings").insert(values).select("id").maybeSingle();

  if (error) {
    redirectWithError(redirectTo, error.message);
  }
  if (!data) {
    redirectWithError(
      redirectTo,
      "Paramètres introuvables. Vérifiez que la clinique est initialisée.",
    );
  }

  revalidateSettings();
  redirectWithSuccess(redirectTo);
}

export async function setClinicPinFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/parametres";
  const parsed = clinicPinSetSchema.safeParse({
    currentPin: read(formData, "currentPin"),
    pin: read(formData, "pin"),
    confirmPin: read(formData, "confirmPin"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Code PIN invalide.");
  }

  await requireAdminOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_clinic_pin", {
    p_pin: parsed.data.pin,
    p_current_pin: parsed.data.currentPin ? parsed.data.currentPin : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateSettings();
  redirectWithSuccess(redirectTo);
}

export async function resetClinicPinFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/parametres";
  const parsed = clinicPinResetSchema.safeParse({
    pin: read(formData, "pin"),
    confirmPin: read(formData, "confirmPin"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Code PIN invalide.");
  }

  await requireAdminOrError(redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("reset_clinic_pin", {
    p_pin: parsed.data.pin,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateSettings();
  redirectWithSuccess(redirectTo);
}

export async function updateClinicHourFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/horaires";
  const parsed = clinicHourSchema.safeParse({
    dayOfWeek: read(formData, "dayOfWeek"),
    openTime: read(formData, "openTime"),
    closeTime: read(formData, "closeTime"),
    isClosed: read(formData, "isClosed"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requireAdminOrError(redirectTo);

  if (!session.profile.clinic_id) {
    redirectWithError(redirectTo, "Votre compte n'est rattaché à aucune clinique.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("clinic_hours").upsert(
    {
      clinic_id: session.profile.clinic_id,
      day_of_week: parsed.data.dayOfWeek,
      open_time: parsed.data.openTime,
      close_time: parsed.data.closeTime,
      is_closed: parsed.data.isClosed,
    },
    { onConflict: "clinic_id,day_of_week" },
  );

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateSettings();
  redirectWithSuccess(redirectTo);
}
