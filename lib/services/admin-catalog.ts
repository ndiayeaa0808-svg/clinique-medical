import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { MedicalSpecialtyRow, ServiceRow } from "@/types/database";

export type AdminServiceListItem = ServiceRow & {
  specialtyName: string | null;
  doctorCount: number;
};

export type AdminSpecialtyListItem = MedicalSpecialtyRow & {
  serviceCount: number;
  doctorCount: number;
};

export type AdminServiceDetail = AdminServiceListItem & {
  doctors: { id: string; name: string }[];
};

export type AdminSpecialtyDetail = AdminSpecialtyListItem & {
  services: Pick<ServiceRow, "id" | "name" | "slug" | "price_xof" | "is_active">[];
};

export type CatalogStats = {
  services: number;
  activeServices: number;
  specialties: number;
  activeSpecialties: number;
};

export type CatalogSpecialtyOption = {
  id: string;
  name: string;
  is_active: boolean;
};

function sanitizeSearch(term: string): string {
  return term
    .trim()
    .slice(0, 60)
    .replace(/[%_,()]/g, " ");
}

export async function getAdminServices(
  filter: {
    q?: string;
    specialtyId?: string;
    status?: "active" | "inactive";
  } = {},
): Promise<AdminServiceListItem[]> {
  const supabase = await createClient();

  let request = supabase
    .from("services")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true })
    .limit(200);

  if (filter.specialtyId) {
    request = request.eq("specialty_id", filter.specialtyId);
  }
  if (filter.status === "active") {
    request = request.eq("is_active", true);
  } else if (filter.status === "inactive") {
    request = request.eq("is_active", false);
  }

  const term = sanitizeSearch(filter.q ?? "");
  if (term.length > 0) {
    const pattern = `%${term}%`;
    request = request.or(`name.ilike.${pattern},description.ilike.${pattern}`);
  }

  const { data: services } = await request;
  const rows = services ?? [];
  if (rows.length === 0) {
    return [];
  }

  const serviceIds = rows.map((row) => row.id);
  const specialtyIds = [
    ...new Set(rows.map((row) => row.specialty_id).filter((id): id is string => Boolean(id))),
  ];

  const [{ data: specialties }, { data: doctorServices }] = await Promise.all([
    specialtyIds.length > 0
      ? supabase.from("medical_specialties").select("id, name").in("id", specialtyIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    supabase.from("doctor_services").select("service_id").in("service_id", serviceIds),
  ]);

  const specialtyById = new Map((specialties ?? []).map((row) => [row.id, row.name]));
  const doctorCountByService = new Map<string, number>();
  for (const row of doctorServices ?? []) {
    doctorCountByService.set(row.service_id, (doctorCountByService.get(row.service_id) ?? 0) + 1);
  }

  return rows.map((service) => ({
    ...service,
    specialtyName: service.specialty_id ? (specialtyById.get(service.specialty_id) ?? null) : null,
    doctorCount: doctorCountByService.get(service.id) ?? 0,
  }));
}

export async function getAdminSpecialties(
  filter: {
    q?: string;
    status?: "active" | "inactive";
  } = {},
): Promise<AdminSpecialtyListItem[]> {
  const supabase = await createClient();

  let request = supabase
    .from("medical_specialties")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true })
    .limit(200);

  if (filter.status === "active") {
    request = request.eq("is_active", true);
  } else if (filter.status === "inactive") {
    request = request.eq("is_active", false);
  }

  const term = sanitizeSearch(filter.q ?? "");
  if (term.length > 0) {
    request = request.ilike("name", `%${term}%`);
  }

  const { data: specialties } = await request;
  const rows = specialties ?? [];
  if (rows.length === 0) {
    return [];
  }

  const specialtyIds = rows.map((row) => row.id);
  const [{ data: services }, { data: doctors }] = await Promise.all([
    supabase.from("services").select("specialty_id").in("specialty_id", specialtyIds),
    supabase
      .from("doctors")
      .select("primary_specialty_id")
      .in("primary_specialty_id", specialtyIds),
  ]);

  const serviceCountBySpecialty = new Map<string, number>();
  for (const row of services ?? []) {
    if (row.specialty_id) {
      serviceCountBySpecialty.set(
        row.specialty_id,
        (serviceCountBySpecialty.get(row.specialty_id) ?? 0) + 1,
      );
    }
  }
  const doctorCountBySpecialty = new Map<string, number>();
  for (const row of doctors ?? []) {
    if (row.primary_specialty_id) {
      doctorCountBySpecialty.set(
        row.primary_specialty_id,
        (doctorCountBySpecialty.get(row.primary_specialty_id) ?? 0) + 1,
      );
    }
  }

  return rows.map((specialty) => ({
    ...specialty,
    serviceCount: serviceCountBySpecialty.get(specialty.id) ?? 0,
    doctorCount: doctorCountBySpecialty.get(specialty.id) ?? 0,
  }));
}

export async function getCatalogStats(): Promise<CatalogStats> {
  const supabase = await createClient();

  const [services, activeServices, specialties, activeSpecialties] = await Promise.all([
    supabase.from("services").select("id", { count: "exact", head: true }),
    supabase.from("services").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("medical_specialties").select("id", { count: "exact", head: true }),
    supabase
      .from("medical_specialties")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
  ]);

  return {
    services: services.count ?? 0,
    activeServices: activeServices.count ?? 0,
    specialties: specialties.count ?? 0,
    activeSpecialties: activeSpecialties.count ?? 0,
  };
}

export async function getAllSpecialties(): Promise<CatalogSpecialtyOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("medical_specialties")
    .select("id, name, is_active")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
}

export async function getAdminServiceDetail(serviceId: string): Promise<AdminServiceDetail | null> {
  const supabase = await createClient();

  const { data: service } = await supabase
    .from("services")
    .select("*")
    .eq("id", serviceId)
    .maybeSingle();

  if (!service) {
    return null;
  }

  const [{ data: specialty }, { data: doctorServices }] = await Promise.all([
    service.specialty_id
      ? supabase
          .from("medical_specialties")
          .select("name")
          .eq("id", service.specialty_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("doctor_services").select("doctor_id").eq("service_id", serviceId),
  ]);

  const doctorIds = [...new Set((doctorServices ?? []).map((row) => row.doctor_id))];
  const { data: doctors } =
    doctorIds.length > 0
      ? await supabase
          .from("v_public_doctors")
          .select("id, first_name, last_name")
          .in("id", doctorIds)
          .order("last_name", { ascending: true })
      : { data: [] as { id: string; first_name: string; last_name: string }[] };

  return {
    ...service,
    specialtyName: specialty?.name ?? null,
    doctorCount: doctorIds.length,
    doctors: (doctors ?? []).map((doctor) => ({
      id: doctor.id,
      name: `Dr ${doctor.first_name} ${doctor.last_name}`.trim(),
    })),
  };
}

export async function getAdminSpecialtyDetail(
  specialtyId: string,
): Promise<AdminSpecialtyDetail | null> {
  const supabase = await createClient();

  const { data: specialty } = await supabase
    .from("medical_specialties")
    .select("*")
    .eq("id", specialtyId)
    .maybeSingle();

  if (!specialty) {
    return null;
  }

  const [{ data: services }, { count: doctorCount }] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, slug, price_xof, is_active")
      .eq("specialty_id", specialtyId)
      .order("name", { ascending: true }),
    supabase
      .from("doctors")
      .select("id", { count: "exact", head: true })
      .eq("primary_specialty_id", specialtyId),
  ]);

  return {
    ...specialty,
    services: services ?? [],
    serviceCount: services?.length ?? 0,
    doctorCount: doctorCount ?? 0,
  };
}
