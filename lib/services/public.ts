import { createPublicClient } from "@/lib/supabase/public";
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
  name: "[NOM_CLINIQUE]",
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

export async function getClinicSettings(): Promise<ClinicSettingsRow> {
  const supabase = createPublicClient();
  if (!supabase) return FALLBACK_CLINIC;

  const { data } = await supabase
    .from("clinic_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  return data ?? FALLBACK_CLINIC;
}

export async function getClinicHours(): Promise<ClinicHourRow[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("clinic_hours")
    .select("*")
    .order("day_of_week", { ascending: true });

  return data ?? [];
}

export async function getActiveSpecialties(): Promise<MedicalSpecialtyRow[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("medical_specialties")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
}

export async function getActiveServices(): Promise<ServiceRow[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
}

export async function getServiceBySlug(slug: string): Promise<ServiceRow | null> {
  const supabase = createPublicClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("services")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  return data;
}

export async function getPublicDoctors(): Promise<PublicDoctorRow[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("v_public_doctors")
    .select("*")
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  return data ?? [];
}

export async function getDoctorIdsForService(serviceId: string): Promise<string[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("doctor_services")
    .select("doctor_id")
    .eq("service_id", serviceId);

  return (data ?? []).map((row) => row.doctor_id);
}

export async function getPublishedBlogPosts(limit = 20): Promise<BlogPostRow[]> {
  const supabase = createPublicClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);

  return data ?? [];
}

export async function getBlogPostBySlug(slug: string): Promise<BlogPostRow | null> {
  const supabase = createPublicClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  return data;
}

export async function getPublicPageBySlug(slug: string): Promise<PublicPageRow | null> {
  const supabase = createPublicClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("public_pages")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  return data;
}
