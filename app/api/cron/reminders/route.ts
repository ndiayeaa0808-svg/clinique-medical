import { NextResponse } from "next/server";

import { getServerEnv } from "@/lib/env";
import { buildReminderContent, reminderWindow } from "@/lib/notifications/reminders";
import { enqueueEmail, processEmailOutbox } from "@/lib/services/notification-outbox";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const { CRON_SECRET } = getServerEnv();

  if (!CRON_SECRET) {
    return process.env.NODE_ENV !== "production";
  }

  return request.headers.get("authorization") === `Bearer ${CRON_SECRET}`;
}

function readAppointmentId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const value = (payload as Record<string, unknown>).appointment_id;
  return typeof value === "string" ? value : null;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    const now = new Date();
    const { fromIso, toIso } = reminderWindow(now);
    const dedupeSince = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const { data: appointments } = await supabase
      .from("appointments")
      .select("id, starts_at, patient_id, doctor_id, status")
      .is("deleted_at", null)
      .in("status", ["pending", "confirmed"])
      .gte("starts_at", fromIso)
      .lte("starts_at", toIso)
      .order("starts_at", { ascending: true });

    const rows = appointments ?? [];
    const patientIds = [...new Set(rows.map((row) => row.patient_id))];
    const doctorIds = [
      ...new Set(rows.map((row) => row.doctor_id).filter((id): id is string => Boolean(id))),
    ];

    const [
      { data: patients },
      { data: doctors },
      { data: recentNotifications },
      { data: recentOutbox },
    ] = await Promise.all([
      patientIds.length > 0
        ? supabase
            .from("patients")
            .select("id, profile_id, first_name, last_name, email")
            .in("id", patientIds)
        : Promise.resolve({ data: [] as PatientContact[] }),
      doctorIds.length > 0
        ? supabase.from("v_public_doctors").select("id, first_name, last_name").in("id", doctorIds)
        : Promise.resolve({ data: [] as DoctorName[] }),
      supabase
        .from("notifications")
        .select("link")
        .eq("type", "appointment_reminder")
        .gte("created_at", dedupeSince),
      supabase
        .from("notification_outbox")
        .select("payload")
        .eq("template", "appointment_reminder")
        .gte("created_at", dedupeSince),
    ]);

    const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
    const doctorNameById = new Map(
      (doctors ?? []).map((doctor) => [
        doctor.id,
        `Dr ${doctor.first_name} ${doctor.last_name}`.trim(),
      ]),
    );
    const notifiedLinks = new Set(
      (recentNotifications ?? [])
        .map((notification) => notification.link)
        .filter((link): link is string => Boolean(link)),
    );
    const emailedAppointments = new Set(
      (recentOutbox ?? [])
        .map((entry) => readAppointmentId(entry.payload))
        .filter((id): id is string => Boolean(id)),
    );

    let notificationsCreated = 0;
    let emailsQueued = 0;

    for (const appointment of rows) {
      const patient = patientById.get(appointment.patient_id);
      if (!patient) {
        continue;
      }

      const doctorName = appointment.doctor_id
        ? (doctorNameById.get(appointment.doctor_id) ?? null)
        : null;
      const content = buildReminderContent({
        patientFirstName: patient.first_name,
        doctorName,
        startsAt: appointment.starts_at,
      });
      const link = `/patient/rendez-vous?rdv=${appointment.id}`;

      if (patient.profile_id && !notifiedLinks.has(link)) {
        const { error } = await supabase.from("notifications").insert({
          user_id: patient.profile_id,
          type: "appointment_reminder",
          title: content.title,
          body: content.body,
          link,
        });
        if (!error) {
          notifiedLinks.add(link);
          notificationsCreated += 1;
        }
      }

      if (patient.email && !emailedAppointments.has(appointment.id)) {
        await enqueueEmail({
          to: patient.email,
          subject: content.subject,
          html: content.html,
          appointmentId: appointment.id,
        });
        emailedAppointments.add(appointment.id);
        emailsQueued += 1;
      }
    }

    const outbox = await processEmailOutbox();

    return NextResponse.json({
      status: "ok",
      range: { from: fromIso, to: toIso },
      appointments: rows.length,
      notificationsCreated,
      emailsQueued,
      outbox,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Erreur inattendue",
      },
      { status: 500 },
    );
  }
}

type PatientContact = {
  id: string;
  profile_id: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
};

type DoctorName = {
  id: string;
  first_name: string;
  last_name: string;
};
