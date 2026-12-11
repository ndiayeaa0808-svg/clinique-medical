"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  adminBlockedSlotSchema,
  adminCreateDoctorSchema,
  adminLeaveDecisionSchema,
  adminScheduleSchema,
  adminUpdateDoctorSchema,
} from "@/lib/validations/admin-doctors";
import type { LeaveStatus } from "@/types/database";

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

type SuccessKey = "cree" | "maj" | "conges" | "planning" | "blocage";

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

function revalidateDoctorAdmin(doctorId?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/medecins");
  revalidatePath("/admin/conges");
  if (doctorId) {
    revalidatePath(`/admin/medecins/${doctorId}`);
  }
}

export async function createDoctorFormAction(formData: FormData): Promise<void> {
  const redirectTo = "/admin/medecins/nouveau";
  const parsed = adminCreateDoctorSchema.safeParse({
    profileId: read(formData, "profileId"),
    specialtyId: read(formData, "specialtyId"),
    duration: read(formData, "duration"),
    bio: read(formData, "bio"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("users.update", redirectTo);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_create_doctor", {
    p_profile_id: parsed.data.profileId,
    p_specialty_id: parsed.data.specialtyId ? parsed.data.specialtyId : null,
    p_duration: parsed.data.duration,
    p_bio: parsed.data.bio ? parsed.data.bio : null,
  });

  if (error || !data) {
    redirectWithError(redirectTo, error?.message ?? "Impossible de créer la fiche médecin.");
  }

  revalidateDoctorAdmin(data.id);
  redirect(`/admin/medecins/${data.id}?cree=1`);
}

export async function updateDoctorFormAction(formData: FormData): Promise<void> {
  const doctorId = read(formData, "doctorId");
  const redirectTo = safeAdminPath(
    read(formData, "redirectTo"),
    doctorId ? `/admin/medecins/${doctorId}` : "/admin/medecins",
  );

  const parsed = adminUpdateDoctorSchema.safeParse({
    doctorId,
    specialtyId: read(formData, "specialtyId"),
    duration: read(formData, "duration"),
    bio: read(formData, "bio"),
    isActive: read(formData, "isActive"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("users.update", redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_doctor", {
    p_doctor_id: parsed.data.doctorId,
    p_specialty_id: parsed.data.specialtyId ? parsed.data.specialtyId : null,
    p_duration: parsed.data.duration,
    p_bio: parsed.data.bio ? parsed.data.bio : null,
    p_is_active: parsed.data.isActive,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctorAdmin(parsed.data.doctorId);
  redirectWithSuccess(redirectTo, "maj");
}

export async function decideLeaveFormAction(formData: FormData): Promise<void> {
  const redirectTo = safeAdminPath(read(formData, "redirectTo"), "/admin/conges");
  const parsed = adminLeaveDecisionSchema.safeParse({
    leaveId: read(formData, "leaveId"),
    status: read(formData, "status"),
    note: read(formData, "note"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("users.update", redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_leave_status", {
    p_leave_id: parsed.data.leaveId,
    p_status: parsed.data.status as LeaveStatus,
    p_note: parsed.data.note ? parsed.data.note : null,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctorAdmin();
  redirectWithSuccess(redirectTo, "conges");
}

export async function saveDoctorScheduleFormAction(formData: FormData): Promise<void> {
  const doctorId = read(formData, "doctorId");
  const redirectTo = doctorId ? `/admin/medecins/${doctorId}` : "/admin/medecins";

  const parsed = adminScheduleSchema.safeParse({
    doctorId,
    dayOfWeek: read(formData, "dayOfWeek"),
    startTime: read(formData, "startTime"),
    endTime: read(formData, "endTime"),
    breakStart: read(formData, "breakStart"),
    breakEnd: read(formData, "breakEnd"),
    slotMinutes: read(formData, "slotMinutes"),
    effectiveFrom: read(formData, "effectiveFrom"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  await requirePermissionOrError("users.update", redirectTo);

  const supabase = await createClient();
  const { error } = await supabase.from("doctor_schedules").insert({
    doctor_id: parsed.data.doctorId,
    day_of_week: parsed.data.dayOfWeek,
    start_time: parsed.data.startTime,
    end_time: parsed.data.endTime,
    break_start: parsed.data.breakStart ? parsed.data.breakStart : null,
    break_end: parsed.data.breakEnd ? parsed.data.breakEnd : null,
    slot_minutes: parsed.data.slotMinutes,
    effective_from: parsed.data.effectiveFrom,
    is_active: true,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctorAdmin(parsed.data.doctorId);
  redirectWithSuccess(redirectTo, "planning");
}

export async function deleteDoctorScheduleFormAction(formData: FormData): Promise<void> {
  const doctorId = read(formData, "doctorId");
  const redirectTo = doctorId ? `/admin/medecins/${doctorId}` : "/admin/medecins";
  const scheduleId = read(formData, "scheduleId");

  if (!scheduleId) {
    redirectWithError(redirectTo, "Plage horaire invalide.");
  }

  await requirePermissionOrError("users.update", redirectTo);

  const supabase = await createClient();
  const { error } = await supabase
    .from("doctor_schedules")
    .update({ is_active: false })
    .eq("id", scheduleId)
    .eq("doctor_id", doctorId);

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctorAdmin(doctorId);
  redirectWithSuccess(redirectTo, "planning");
}

export async function addDoctorBlockedSlotFormAction(formData: FormData): Promise<void> {
  const doctorId = read(formData, "doctorId");
  const redirectTo = doctorId ? `/admin/medecins/${doctorId}` : "/admin/medecins";

  const parsed = adminBlockedSlotSchema.safeParse({
    doctorId,
    startAt: read(formData, "startAt"),
    endAt: read(formData, "endAt"),
    reason: read(formData, "reason"),
  });

  if (!parsed.success) {
    redirectWithError(redirectTo, parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const session = await requirePermissionOrError("users.update", redirectTo);
  const supabase = await createClient();
  const { error } = await supabase.from("blocked_slots").insert({
    doctor_id: parsed.data.doctorId,
    start_at: new Date(parsed.data.startAt).toISOString(),
    end_at: new Date(parsed.data.endAt).toISOString(),
    reason: parsed.data.reason ? parsed.data.reason : null,
    created_by: session.profile.id,
  });

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctorAdmin(parsed.data.doctorId);
  redirectWithSuccess(redirectTo, "blocage");
}

export async function deleteDoctorBlockedSlotFormAction(formData: FormData): Promise<void> {
  const doctorId = read(formData, "doctorId");
  const redirectTo = doctorId ? `/admin/medecins/${doctorId}` : "/admin/medecins";
  const slotId = read(formData, "slotId");

  if (!slotId) {
    redirectWithError(redirectTo, "Créneau bloqué invalide.");
  }

  await requirePermissionOrError("users.update", redirectTo);

  const supabase = await createClient();
  const { error } = await supabase
    .from("blocked_slots")
    .delete()
    .eq("id", slotId)
    .eq("doctor_id", doctorId);

  if (error) {
    redirectWithError(redirectTo, error.message);
  }

  revalidateDoctorAdmin(doctorId);
  redirectWithSuccess(redirectTo, "blocage");
}
