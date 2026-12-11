"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils/slug";
import {
  serviceCreateSchema,
  servicePricingSchema,
  serviceUpdateSchema,
  specialtyCreateSchema,
  specialtyUpdateSchema,
} from "@/lib/validations/admin-catalog";

type SuccessKey = "cree" | "maj" | "tarif" | "supprime" | "desactive";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function safeAdminPath(value: string, fallback: string): string {
  return value.startsWith("/admin") ? value : fallback;
}

function redirectWithError(path: string, message: string): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set("erreur", message);
  redirect(`${target.pathname}${target.search}`);
}

function redirectWithSuccess(path: string, key: SuccessKey): never {
  const target = new URL(path, "http://localhost");
  target.searchParams.set(key, "1");
  redirect(`${target.pathname}${target.search}`);
}

async function requirePermissionOrError(permission: string, redirectTo: string) {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes(permission)) {
    redirectWithError(redirectTo, "Vous n'avez pas les droits nécessaires pour cette action.");
  }
  return session;
}

function resolveSlug(name: string, slug: string, redirectTo: string): string {
  const value = slug.trim().length > 0 ? slug.trim() : slugify(name);
  if (value.length === 0) {
    redirectWithError(redirectTo, "Identifiant URL introuvable. Renseignez-le manuellement.");
  }
  return value;
}

function mapWriteError(
  error: { code?: string; message: string },
  duplicateMessage: string,
): string {
  if (error.code === "23505") {
    return duplicateMessage;
  }
  if (error.code === "23514") {
    return "Valeur hors limites. Vérifiez les champs du formulaire.";
  }
  return error.message;
}

function revalidateCatalog(extra?: string[]) {
  for (const path of [
    "/admin",
    "/admin/services",
    "/admin/specialites",
    "/admin/tarifs",
    "/services",
    "/specialites",
    "/tarifs",
    "/rendez-vous",
    "/equipe",
    ...(extra ?? []),
  ]) {
    revalidatePath(path);
  }
}

export async function createServiceFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/services/nouveau";
  const parsed = serviceCreateSchema.safeParse({
    name: read(formData, "name"),
    slug: read(formData, "slug"),
    description: read(formData, "description"),
    specialtyId: read(formData, "specialtyId"),
    priceXof: read(formData, "priceXof"),
    durationMinutes: read(formData, "durationMinutes"),
    imageUrl: read(formData, "imageUrl"),
    sortOrder: read(formData, "sortOrder"),
    isActive: read(formData, "isActive"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("catalog.manage", redirectTo);
  const slug = resolveSlug(parsed.data.name, parsed.data.slug ?? "", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .insert({
      name: parsed.data.name,
      slug,
      description: parsed.data.description ? parsed.data.description : null,
      specialty_id: parsed.data.specialtyId ? parsed.data.specialtyId : null,
      price_xof: parsed.data.priceXof,
      duration_minutes: parsed.data.durationMinutes,
      image_url: parsed.data.imageUrl ? parsed.data.imageUrl : null,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithError(
      redirectTo,
      error
        ? mapWriteError(error, "Cet identifiant URL est déjà utilisé.")
        : "Impossible de créer le service.",
    );
  }

  revalidateCatalog([`/admin/services/${data.id}`, `/services/${slug}`]);
  redirect(`/admin/services/${data.id}?cree=1`);
}

export async function updateServiceFormAction(formData: FormData): Promise<void> {
  const serviceId = read(formData, "serviceId");
  const redirectTo = safeAdminPath(
    read(formData, "redirectTo"),
    serviceId ? `/admin/services/${serviceId}` : "/admin/services",
  );

  const parsed = serviceUpdateSchema.safeParse({
    serviceId,
    name: read(formData, "name"),
    slug: read(formData, "slug"),
    description: read(formData, "description"),
    specialtyId: read(formData, "specialtyId"),
    priceXof: read(formData, "priceXof"),
    durationMinutes: read(formData, "durationMinutes"),
    imageUrl: read(formData, "imageUrl"),
    sortOrder: read(formData, "sortOrder"),
    isActive: read(formData, "isActive"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("catalog.manage", redirectTo);
  const slug = resolveSlug(parsed.data.name, parsed.data.slug ?? "", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .update({
      name: parsed.data.name,
      slug,
      description: parsed.data.description ? parsed.data.description : null,
      specialty_id: parsed.data.specialtyId ? parsed.data.specialtyId : null,
      price_xof: parsed.data.priceXof,
      duration_minutes: parsed.data.durationMinutes,
      image_url: parsed.data.imageUrl ? parsed.data.imageUrl : null,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    })
    .eq("id", parsed.data.serviceId)
    .select("id")
    .maybeSingle();

  if (error) {
    redirectWithError(redirectTo, mapWriteError(error, "Cet identifiant URL est déjà utilisé."));
  }
  if (!data) {
    redirectWithError(redirectTo, "Service introuvable.");
  }

  revalidateCatalog([`/admin/services/${parsed.data.serviceId}`, `/services/${slug}`]);
  redirectWithSuccess(redirectTo, "maj");
}

export async function updateServicePricingFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeAdminPath(read(formData, "redirectTo"), "/admin/tarifs");
  const parsed = servicePricingSchema.safeParse({
    serviceId: read(formData, "serviceId"),
    priceXof: read(formData, "priceXof"),
    durationMinutes: read(formData, "durationMinutes"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("catalog.manage", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .update({
      price_xof: parsed.data.priceXof,
      duration_minutes: parsed.data.durationMinutes,
    })
    .eq("id", parsed.data.serviceId)
    .select("id, slug")
    .maybeSingle();

  if (error) {
    redirectWithError(redirectTo, mapWriteError(error, "Service introuvable."));
  }
  if (!data) {
    redirectWithError(redirectTo, "Service introuvable.");
  }

  revalidateCatalog([`/admin/services/${parsed.data.serviceId}`, `/services/${data.slug}`]);
  redirectWithSuccess(redirectTo, "tarif");
}

export async function deleteServiceFormAction(formData: FormData): Promise<void> {
  const serviceId = read(formData, "serviceId");
  const redirectTo = safeAdminPath(read(formData, "redirectTo"), "/admin/services");

  if (!uuidPattern.test(serviceId)) {
    redirectWithError(redirectTo, "Service invalide.");
  }

  await requirePermissionOrError("catalog.manage", redirectTo);
  const supabase = await createClient();

  const [{ count: appointmentCount }, { count: invoiceCount }] = await Promise.all([
    supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("service_id", serviceId),
    supabase
      .from("invoice_items")
      .select("id", { count: "exact", head: true })
      .eq("service_id", serviceId),
  ]);

  const isUsed = (appointmentCount ?? 0) + (invoiceCount ?? 0) > 0;

  if (isUsed) {
    const { error } = await supabase
      .from("services")
      .update({ is_active: false })
      .eq("id", serviceId);

    if (error) {
      redirectWithError(redirectTo, error.message);
    }

    revalidateCatalog([`/admin/services/${serviceId}`]);
    redirectWithSuccess("/admin/services", "desactive");
  }

  const { error } = await supabase.from("services").delete().eq("id", serviceId);

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateCatalog();
  redirectWithSuccess("/admin/services", "supprime");
}

export async function createSpecialtyFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/specialites/nouveau";
  const parsed = specialtyCreateSchema.safeParse({
    name: read(formData, "name"),
    slug: read(formData, "slug"),
    description: read(formData, "description"),
    icon: read(formData, "icon"),
    sortOrder: read(formData, "sortOrder"),
    isActive: read(formData, "isActive"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("catalog.manage", redirectTo);
  const slug = resolveSlug(parsed.data.name, parsed.data.slug ?? "", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medical_specialties")
    .insert({
      name: parsed.data.name,
      slug,
      description: parsed.data.description ? parsed.data.description : null,
      icon: parsed.data.icon ? parsed.data.icon : null,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirectWithError(
      redirectTo,
      error
        ? mapWriteError(error, "Cet identifiant URL est déjà utilisé.")
        : "Impossible de créer la spécialité.",
    );
  }

  revalidateCatalog([`/admin/specialites/${data.id}`]);
  redirect(`/admin/specialites/${data.id}?cree=1`);
}

export async function updateSpecialtyFormAction(formData: FormData): Promise<void> {
  const specialtyId = read(formData, "specialtyId");
  const redirectTo = safeAdminPath(
    read(formData, "redirectTo"),
    specialtyId ? `/admin/specialites/${specialtyId}` : "/admin/specialites",
  );

  const parsed = specialtyUpdateSchema.safeParse({
    specialtyId,
    name: read(formData, "name"),
    slug: read(formData, "slug"),
    description: read(formData, "description"),
    icon: read(formData, "icon"),
    sortOrder: read(formData, "sortOrder"),
    isActive: read(formData, "isActive"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("catalog.manage", redirectTo);
  const slug = resolveSlug(parsed.data.name, parsed.data.slug ?? "", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medical_specialties")
    .update({
      name: parsed.data.name,
      slug,
      description: parsed.data.description ? parsed.data.description : null,
      icon: parsed.data.icon ? parsed.data.icon : null,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    })
    .eq("id", parsed.data.specialtyId)
    .select("id")
    .maybeSingle();

  if (error) {
    redirectWithError(redirectTo, mapWriteError(error, "Cet identifiant URL est déjà utilisé."));
  }
  if (!data) {
    redirectWithError(redirectTo, "Spécialité introuvable.");
  }

  revalidateCatalog([`/admin/specialites/${parsed.data.specialtyId}`]);
  redirectWithSuccess(redirectTo, "maj");
}

export async function deleteSpecialtyFormAction(formData: FormData): Promise<void> {
  const specialtyId = read(formData, "specialtyId");
  const redirectTo = safeAdminPath(read(formData, "redirectTo"), "/admin/specialites");

  if (!uuidPattern.test(specialtyId)) {
    redirectWithError(redirectTo, "Spécialité invalide.");
  }

  await requirePermissionOrError("catalog.manage", redirectTo);
  const supabase = await createClient();

  const [{ count: serviceCount }, { count: doctorCount }] = await Promise.all([
    supabase
      .from("services")
      .select("id", { count: "exact", head: true })
      .eq("specialty_id", specialtyId),
    supabase
      .from("doctors")
      .select("id", { count: "exact", head: true })
      .eq("primary_specialty_id", specialtyId),
  ]);

  const isUsed = (serviceCount ?? 0) + (doctorCount ?? 0) > 0;

  if (isUsed) {
    const { error } = await supabase
      .from("medical_specialties")
      .update({ is_active: false })
      .eq("id", specialtyId);

    if (error) {
      redirectWithError(redirectTo, error.message);
    }

    revalidateCatalog([`/admin/specialites/${specialtyId}`]);
    redirectWithSuccess("/admin/specialites", "desactive");
  }

  const { error } = await supabase
    .from("medical_specialties")
    .delete()
    .eq("id", specialtyId);

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateCatalog();
  redirectWithSuccess("/admin/specialites", "supprime");
}
