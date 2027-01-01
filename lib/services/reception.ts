import "server-only";

import { createClient } from "@/lib/supabase/server";
import { addDaysToIsoDate } from "@/lib/utils/format";
import type {
  AppointmentReminderRow,
  AppointmentRow,
  PatientRow,
} from "@/types/database";

export type ReceptionAppointment = AppointmentRow & {
  patient: Pick<
    PatientRow,
    "id" | "first_name" | "last_name" | "patient_number" | "phone"
  > | null;
  doctorName: string | null;
  responsibleDoctorName: string | null;
  specialtyName: string | null;
  serviceName: string | null;
  lastReminder: AppointmentReminderRow | null;
};

async function enrichAppointments(rows: AppointmentRow[]): Promise<ReceptionAppointment[]> {
  if (rows.length === 0) {
    return [];
  }

  const supabase = await createClient();
  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const doctorIds = [
    ...new Set(
      rows
        .flatMap((row) => [row.doctor_id, row.responsible_doctor_id])
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const serviceIds = [
    ...new Set(rows.map((row) => row.service_id).filter((id): id is string => Boolean(id))),
  ];
  const appointmentIds = rows.map((row) => row.id);

  const [{ data: patients }, { data: doctors }, servicesResult, remindersResult] =
    await Promise.all([
      supabase
        .from("patients")
        .select("id, first_name, last_name, patient_number, phone")
        .in("id", patientIds),
      doctorIds.length > 0
        ? supabase
            .from("v_public_doctors")
            .select("id, first_name, last_name, specialty_name")
            .in("id", doctorIds)
        : Promise.resolve({
            data: [] as {
              id: string;
              first_name: string;
              last_name: string;
              specialty_name: string | null;
            }[],
          }),
      serviceIds.length > 0
        ? supabase.from("services").select("id, name").in("id", serviceIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[] }),
      supabase
        .from("appointment_reminders")
        .select("*")
        .in("appointment_id", appointmentIds)
        .order("created_at", { ascending: false }),
    ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const doctorById = new Map((doctors ?? []).map((doctor) => [doctor.id, doctor]));
  const serviceById = new Map(
    (servicesResult.data ?? []).map((service) => [service.id, service.name]),
  );
  const lastReminderById = new Map<string, AppointmentReminderRow>();
  for (const reminder of remindersResult.data ?? []) {
    if (!lastReminderById.has(reminder.appointment_id)) {
      lastReminderById.set(reminder.appointment_id, reminder);
    }
  }

  return rows.map((row) => {
    const doctor = row.doctor_id ? doctorById.get(row.doctor_id) : undefined;
    const responsibleDoctor = row.responsible_doctor_id
      ? doctorById.get(row.responsible_doctor_id)
      : undefined;
    return {
      ...row,
      patient: patientById.get(row.patient_id) ?? null,
      doctorName: doctor ? `Dr ${doctor.first_name} ${doctor.last_name}` : null,
      responsibleDoctorName: responsibleDoctor
        ? `Dr ${responsibleDoctor.first_name} ${responsibleDoctor.last_name}`
        : null,
      specialtyName: doctor?.specialty_name ?? null,
      serviceName: row.service_id ? (serviceById.get(row.service_id) ?? null) : null,
      lastReminder: lastReminderById.get(row.id) ?? null,
    };
  });
}

export async function getReceptionDay(date: string): Promise<ReceptionAppointment[]> {
  const supabase = await createClient();
  const fromIso = `${date}T00:00:00.000Z`;
  const toIso = `${addDaysToIsoDate(date, 1)}T00:00:00.000Z`;

  const { data: appointments } = await supabase
    .from("appointments")
    .select("*")
    .is("deleted_at", null)
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso)
    .order("starts_at", { ascending: true });

  return enrichAppointments(appointments ?? []);
}

export async function getReceptionAppointments(
  limit = 150,
): Promise<ReceptionAppointment[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("appointments")
    .select("*")
    .is("deleted_at", null)
    .order("starts_at", { ascending: false })
    .limit(limit);

  return enrichAppointments(data ?? []);
}

export async function getReceptionDayWithNow(
  date: string,
): Promise<{ entries: ReceptionAppointment[]; now: number }> {
  const entries = await getReceptionDay(date);
  return { entries, now: Date.now() };
}

export async function searchReceptionPatients(query: string): Promise<PatientRow[]> {
  const supabase = await createClient();
  const term = query.trim().slice(0, 60).replace(/[%_,()]/g, " ");
  let request = supabase
    .from("patients")
    .select("*")
    .is("deleted_at", null)
    .eq("is_archived", false);

  if (term.length > 0) {
    const pattern = `%${term}%`;
    request = request.or(
      [
        `first_name.ilike.${pattern}`,
        `last_name.ilike.${pattern}`,
        `phone.ilike.${pattern}`,
        `patient_number.ilike.${pattern}`,
        `email.ilike.${pattern}`,
      ].join(","),
    );
  }

  const { data } = await request.order("created_at", { ascending: false }).limit(50);
  return data ?? [];
}

export async function getReceptionPatient(id: string): Promise<PatientRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("patients")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  return data ?? null;
}

export async function getPatientAppointments(
  patientId: string,
): Promise<ReceptionAppointment[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("appointments")
    .select("*")
    .eq("patient_id", patientId)
    .is("deleted_at", null)
    .order("starts_at", { ascending: false })
    .limit(50);

  return enrichAppointments(data ?? []);
}

export async function getPatientAppointmentsWithNow(
  patientId: string,
): Promise<{ appointments: ReceptionAppointment[]; now: number }> {
  const appointments = await getPatientAppointments(patientId);
  return { appointments, now: Date.now() };
}
