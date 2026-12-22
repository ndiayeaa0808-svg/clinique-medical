import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  PatientRow,
  QueueTicketRow,
  QueueTicketStatus,
} from "@/types/database";

type PatientSummary = Pick<
  PatientRow,
  "id" | "first_name" | "last_name" | "patient_number" | "phone"
>;

export type QueueTicketItem = QueueTicketRow & {
  patient: PatientSummary | null;
  doctorName: string | null;
  serviceName: string | null;
  serviceNames: string[];
};

export type QueueBoard = {
  tickets: QueueTicketItem[];
  counts: Record<QueueTicketStatus, number>;
  active: number;
};

async function enrichTickets(rows: QueueTicketRow[]): Promise<QueueTicketItem[]> {
  if (rows.length === 0) {
    return [];
  }

  const supabase = await createClient();
  const patientIds = [...new Set(rows.map((row) => row.patient_id))];
  const doctorIds = [
    ...new Set(rows.map((row) => row.doctor_id).filter((id): id is string => Boolean(id))),
  ];
  const serviceIds = [
    ...new Set(rows.map((row) => row.service_id).filter((id): id is string => Boolean(id))),
  ];

  const [{ data: patients }, doctorsResult, servicesResult] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number, phone")
      .in("id", patientIds),
    doctorIds.length > 0
      ? supabase
          .from("v_public_doctors")
          .select("id, first_name, last_name")
          .in("id", doctorIds)
      : Promise.resolve({ data: [] as { id: string; first_name: string; last_name: string }[] }),
    serviceIds.length > 0
      ? supabase.from("services").select("id, name").in("id", serviceIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const doctorById = new Map((doctorsResult.data ?? []).map((doctor) => [doctor.id, doctor]));
  const serviceById = new Map(
    (servicesResult.data ?? []).map((service) => [service.id, service.name]),
  );

  return rows.map((row) => {
    const doctor = row.doctor_id ? doctorById.get(row.doctor_id) : undefined;
    const requestedNames = Array.isArray(row.requested_services)
      ? row.requested_services
          .map((item) => (typeof item?.name === "string" ? item.name.trim() : ""))
          .filter(Boolean)
      : [];
    const primaryName = row.service_id ? (serviceById.get(row.service_id) ?? null) : null;
    const serviceNames = requestedNames.length > 0 ? requestedNames : primaryName ? [primaryName] : [];
    return {
      ...row,
      patient: patientById.get(row.patient_id) ?? null,
      doctorName: doctor ? `Dr ${doctor.first_name} ${doctor.last_name}` : null,
      serviceName: serviceNames.length > 0 ? serviceNames.join(", ") : null,
      serviceNames,
    };
  });
}

const STATUS_ORDER: Record<QueueTicketStatus, number> = {
  waiting: 0,
  called: 1,
  in_consultation: 2,
  completed: 3,
  cancelled: 4,
  no_show: 5,
};

export async function getQueueTickets(date: string): Promise<QueueTicketItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("queue_tickets")
    .select("*")
    .eq("ticket_date", date)
    .order("issued_at", { ascending: true });

  const tickets = await enrichTickets(data ?? []);
  return tickets.sort((a, b) => {
    const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (byStatus !== 0) {
      return byStatus;
    }
    return new Date(a.issued_at).getTime() - new Date(b.issued_at).getTime();
  });
}

export async function getQueueBoard(date: string): Promise<QueueBoard> {
  const tickets = await getQueueTickets(date);
  const counts: Record<QueueTicketStatus, number> = {
    waiting: 0,
    called: 0,
    in_consultation: 0,
    completed: 0,
    cancelled: 0,
    no_show: 0,
  };
  for (const ticket of tickets) {
    counts[ticket.status] += 1;
  }
  return {
    tickets,
    counts,
    active: counts.waiting + counts.called + counts.in_consultation,
  };
}

export async function getDoctorQueueTickets(
  _doctorId: string,
  date: string,
): Promise<QueueTicketItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("queue_tickets")
    .select("*")
    .eq("ticket_date", date)
    .in("status", ["waiting", "called", "in_consultation"])
    .order("issued_at", { ascending: true });

  const tickets = await enrichTickets(data ?? []);
  return tickets.sort((a, b) => {
    const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (byStatus !== 0) {
      return byStatus;
    }
    return new Date(a.issued_at).getTime() - new Date(b.issued_at).getTime();
  });
}

export async function getQueueTicket(id: string): Promise<QueueTicketItem | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("queue_tickets").select("*").eq("id", id).maybeSingle();
  if (!data) {
    return null;
  }
  const [ticket] = await enrichTickets([data]);
  return ticket ?? null;
}

export async function getPatientQueueTickets(patientId: string): Promise<QueueTicketItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("queue_tickets")
    .select("*")
    .eq("patient_id", patientId)
    .order("issued_at", { ascending: false })
    .limit(20);
  return enrichTickets(data ?? []);
}
