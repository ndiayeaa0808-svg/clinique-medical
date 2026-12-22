import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type {
  BlogPostRow,
  ClinicHourRow,
  ClinicSettingsRow,
  MedicalSpecialtyRow,
  PublicDoctorRow,
  PublicPageRow,
  ServiceRow,
} from "@/types/database";

export const FALLBACK_CLINIC: ClinicSettingsRow = {
  id: "00000000-0000-0000-0000-000000000000",
  clinic_id: null,
  name: "Clinique Médicale",
  legal_name: null,
  address: "[ADRESSE]",
  city: "Dakar",
  country: "Sénégal",
  phone: null,
  email: null,
  timezone: "Africa/Dakar",
  currency: "XOF",
  logo_url: null,
  primary_color: null,
  updated_at: "2026-01-01T00:00:00.000Z",
};

export const getClinicSettings = cache(async (): Promise<ClinicSettingsRow> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("clinic_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  return data ?? FALLBACK_CLINIC;
});

export const getClinicHours = cache(async (): Promise<ClinicHourRow[]> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("clinic_hours")
    .select("*")
    .order("day_of_week", { ascending: true });

  return data ?? [];
});

export const getActiveSpecialties = cache(async (): Promise<MedicalSpecialtyRow[]> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("medical_specialties")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
});

export const getActiveServices = cache(async (): Promise<ServiceRow[]> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .eq("category", "consultation")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
});

export const getServiceBySlug = cache(async (slug: string): Promise<ServiceRow | null> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("services")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .eq("category", "consultation")
    .maybeSingle();

  return data;
});

export const getPublicDoctors = cache(async (): Promise<PublicDoctorRow[]> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("v_public_doctors")
    .select("*")
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  return data ?? [];
});

export const getDoctorIdsForService = cache(async (serviceId: string): Promise<string[]> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("doctor_services")
    .select("doctor_id")
    .eq("service_id", serviceId);

  return (data ?? []).map((row) => row.doctor_id);
});

/**
 * Correspondance prestation → praticiens, en une seule requête (évite N appels
 * au moment de construire le rendez-vous express).
 */
export const getDoctorServiceMap = cache(async (): Promise<Record<string, string[]>> => {
  const supabase = await createClient();

  const { data } = await supabase.from("doctor_services").select("doctor_id, service_id");

  const map: Record<string, string[]> = {};
  for (const row of data ?? []) {
    (map[row.service_id] ??= []).push(row.doctor_id);
  }
  return map;
});

export const getPublishedBlogPosts = cache(async (limit = 20): Promise<BlogPostRow[]> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);

  return data ?? [];
});

export const getBlogPostBySlug = cache(async (slug: string): Promise<BlogPostRow | null> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  return data;
});

export const getPublicPageBySlug = cache(async (slug: string): Promise<PublicPageRow | null> => {
  const supabase = await createClient();

  const { data } = await supabase
    .from("public_pages")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  return data;
});
