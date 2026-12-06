import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  BlockedSlotRow,
  DoctorLeaveRow,
  DoctorRow,
  DoctorScheduleRow,
  ProfileRow,
  ServiceRow,
} from "@/types/database";

export type AdminDoctorListItem = {
  doctor: DoctorRow;
  profile: Pick<
    ProfileRow,
    "id" | "first_name" | "last_name" | "email" | "phone" | "is_active"
  > | null;
  specialtyName: string | null;
  pendingLeaves: number;
};

export type AdminDoctorDetail = {
  doctor: DoctorRow;
  profile: ProfileRow | null;
  specialtyName: string | null;
  schedules: DoctorScheduleRow[];
  leaves: DoctorLeaveRow[];
  blockedSlots: BlockedSlotRow[];
  services: Pick<ServiceRow, "id" | "name" | "price_xof">[];
};

export type AdminLeaveListItem = DoctorLeaveRow & {
  doctorName: string | null;
  doctorNumber: string | null;
};

export type AdminSpecialtyOption = {
  id: string;
  name: string;
};

export type AdminDoctorStats = {
  total: number;
  active: number;
  pendingLeaves: number;
};

function sanitizeSearch(term: string): string {
  return term.trim().slice(0, 60).replace(/[%_,()]/g, " ");
}

export async function getAdminDoctors(filter: {
  q?: string;
  specialtyId?: string;
  status?: "active" | "inactive";
} = {}): Promise<AdminDoctorListItem[]> {
  const supabase = await createClient();

  let request = supabase
    .from("doctors")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (filter.specialtyId) {
    request = request.eq("primary_specialty_id", filter.specialtyId);
  }
  if (filter.status === "active") {
    request = request.eq("is_active", true);
  } else if (filter.status === "inactive") {
    request = request.eq("is_active", false);
  }

  const term = sanitizeSearch(filter.q ?? "");
  if (term.length > 0) {
    const pattern = `%${term}%`;
    const { data: profileMatches } = await supabase
      .from("profiles")
      .select("id")
      .or(
        [
          `first_name.ilike.${pattern}`,
          `last_name.ilike.${pattern}`,
          `email.ilike.${pattern}`,
          `phone.ilike.${pattern}`,
        ].join(","),
      )
      .limit(200);

    const profileIds = (profileMatches ?? []).map((row) => row.id);
    const parts = [`doctor_number.ilike.${pattern}`];
    if (profileIds.length > 0) {
      parts.push(`profile_id.in.(${profileIds.join(",")})`);
    }
    request = request.or(parts.join(","));
  }

  const { data: doctors } = await request;
  const rows = doctors ?? [];
  if (rows.length === 0) {
    return [];
  }

  const profileIds = [...new Set(rows.map((row) => row.profile_id))];
  const doctorIds = rows.map((row) => row.id);
  const specialtyIds = [
    ...new Set(
      rows
        .map((row) => row.primary_specialty_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [profilesResult, specialtiesResult, leavesResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, first_name, last_name, email, phone, is_active")
      .in("id", profileIds),
    specialtyIds.length > 0
      ? supabase
          .from("medical_specialties")
          .select("id, name")
          .in("id", specialtyIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    supabase
      .from("doctor_leaves")
      .select("doctor_id")
      .in("doctor_id", doctorIds)
      .eq("status", "pending"),
  ]);

  const profileById = new Map((profilesResult.data ?? []).map((row) => [row.id, row]));
  const specialtyById = new Map(
    (specialtiesResult.data ?? []).map((row) => [row.id, row.name]),
  );
  const pendingByDoctor = new Map<string, number>();
  for (const leave of leavesResult.data ?? []) {
    pendingByDoctor.set(leave.doctor_id, (pendingByDoctor.get(leave.doctor_id) ?? 0) + 1);
  }

  return rows.map((doctor) => ({
    doctor,
    profile: profileById.get(doctor.profile_id) ?? null,
    specialtyName: doctor.primary_specialty_id
      ? (specialtyById.get(doctor.primary_specialty_id) ?? null)
      : null,
    pendingLeaves: pendingByDoctor.get(doctor.id) ?? 0,
  }));
}

export async function getAdminDoctorDetail(
  doctorId: string,
): Promise<AdminDoctorDetail | null> {
  const supabase = await createClient();

  const { data: doctor } = await supabase
    .from("doctors")
    .select("*")
    .eq("id", doctorId)
    .maybeSingle();

  if (!doctor) {
    return null;
  }

  const [
    { data: profile },
    specialtyResult,
    { data: schedules },
    { data: leaves },
    { data: blockedSlots },
    { data: doctorServices },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", doctor.profile_id).maybeSingle(),
    doctor.primary_specialty_id
      ? supabase
          .from("medical_specialties")
          .select("name")
          .eq("id", doctor.primary_specialty_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("doctor_schedules")
      .select("*")
      .eq("doctor_id", doctorId)
      .eq("is_active", true)
      .order("day_of_week", { ascending: true })
      .order("start_time", { ascending: true }),
    supabase
      .from("doctor_leaves")
      .select("*")
      .eq("doctor_id", doctorId)
      .order("start_date", { ascending: false }),
    supabase
      .from("blocked_slots")
      .select("*")
      .eq("doctor_id", doctorId)
      .gte("end_at", new Date().toISOString())
      .order("start_at", { ascending: true }),
    supabase.from("doctor_services").select("service_id").eq("doctor_id", doctorId),
  ]);

  const serviceIds = (doctorServices ?? []).map((row) => row.service_id);
  const servicesResult =
    serviceIds.length > 0
      ? await supabase
          .from("services")
          .select("id, name, price_xof")
          .in("id", serviceIds)
          .eq("is_active", true)
          .order("name", { ascending: true })
      : { data: [] as Pick<ServiceRow, "id" | "name" | "price_xof">[] };

  return {
    doctor,
    profile: profile ?? null,
    specialtyName: specialtyResult.data?.name ?? null,
    schedules: schedules ?? [],
    leaves: leaves ?? [],
    blockedSlots: blockedSlots ?? [],
    services: servicesResult.data ?? [],
  };
}

export async function getDoctorCandidates(): Promise<ProfileRow[]> {
  const supabase = await createClient();

  const [{ data: doctors }, { data: doctorRoles }] = await Promise.all([
    supabase.from("doctors").select("profile_id"),
    supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "doctor")
      .eq("is_active", true),
  ]);

  const existing = new Set((doctors ?? []).map((row) => row.profile_id));
  const candidateIds = [
    ...new Set(
      (doctorRoles ?? [])
        .map((row) => row.user_id)
        .filter((id) => !existing.has(id)),
    ),
  ];

  if (candidateIds.length === 0) {
    return [];
  }

  const { data: profiles } = await supabase
    .from("profiles")
    .select("*")
    .in("id", candidateIds)
    .is("deleted_at", null)
    .eq("is_active", true)
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true })
    .limit(100);

  return profiles ?? [];
}

export async function getAdminLeaves(filter: {
  status?: "pending" | "approved" | "rejected";
  doctorId?: string;
  q?: string;
} = {}): Promise<AdminLeaveListItem[]> {
  const supabase = await createClient();

  let doctorIds: string[] | null = null;
  const term = sanitizeSearch(filter.q ?? "");
  if (term.length > 0) {
    const pattern = `%${term}%`;
    const { data: profileMatches } = await supabase
      .from("profiles")
      .select("id")
      .or(
        [
          `first_name.ilike.${pattern}`,
          `last_name.ilike.${pattern}`,
          `email.ilike.${pattern}`,
        ].join(","),
      )
      .limit(200);

    const profileIds = (profileMatches ?? []).map((row) => row.id);
    if (profileIds.length === 0) {
      return [];
    }

    const { data: doctors } = await supabase
      .from("doctors")
      .select("id")
      .in("profile_id", profileIds);

    doctorIds = (doctors ?? []).map((row) => row.id);
    if (doctorIds.length === 0) {
      return [];
    }
  }

  let request = supabase
    .from("doctor_leaves")
    .select("*")
    .order("start_date", { ascending: false })
    .limit(200);

  if (filter.status) {
    request = request.eq("status", filter.status);
  }
  if (filter.doctorId) {
    request = request.eq("doctor_id", filter.doctorId);
  }
  if (doctorIds) {
    request = request.in("doctor_id", doctorIds);
  }

  const { data: leaves } = await request;
  const rows = leaves ?? [];
  if (rows.length === 0) {
    return [];
  }

  const doctorIdsToFetch = [...new Set(rows.map((row) => row.doctor_id))];
  const { data: doctors } = await supabase
    .from("doctors")
    .select("id, doctor_number, profile_id")
    .in("id", doctorIdsToFetch);

  const doctorById = new Map((doctors ?? []).map((row) => [row.id, row]));
  const profileIds = [
    ...new Set(
      (doctors ?? [])
        .map((row) => row.profile_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, first_name, last_name")
    .in("id", profileIds);

  const profileById = new Map((profiles ?? []).map((row) => [row.id, row]));

  return rows.map((leave) => {
    const doctor = doctorById.get(leave.doctor_id);
    const profile = doctor ? profileById.get(doctor.profile_id) : undefined;
    return {
      ...leave,
      doctorName: profile
        ? `Dr ${profile.first_name} ${profile.last_name}`.trim()
        : null,
      doctorNumber: doctor?.doctor_number ?? null,
    };
  });
}

export async function getActiveSpecialties(): Promise<AdminSpecialtyOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("medical_specialties")
    .select("id, name")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return data ?? [];
}

export async function getAdminDoctorStats(): Promise<AdminDoctorStats> {
  const supabase = await createClient();

  const [total, active, pending] = await Promise.all([
    supabase.from("doctors").select("id", { count: "exact", head: true }),
    supabase
      .from("doctors")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("doctor_leaves")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
  ]);

  return {
    total: total.count ?? 0,
    active: active.count ?? 0,
    pendingLeaves: pending.count ?? 0,
  };
}
