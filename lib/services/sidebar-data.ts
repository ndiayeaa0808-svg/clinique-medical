import "server-only";

import type { SessionContext } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import type { NavBadges } from "@/lib/permissions/navigation";
import { createClient } from "@/lib/supabase/server";
import { addDaysToIsoDate, todayInDakar } from "@/lib/utils/format";

function emptyBadges(): NavBadges {
  return {
    queueWaiting: 0,
    pendingAdmissions: 0,
    todayAppointments: 0,
    unpaidInvoices: 0,
    availableLabResults: 0,
  };
}

/**
 * Compteurs réels affichés en pastille dans le menu latéral. Chaque requête
 * n'est exécutée que si la session porte la permission correspondante.
 */
export async function getSidebarBadges(
  context: SessionContext,
  doctorId: string | null = null,
): Promise<NavBadges> {
  const badges = emptyBadges();
  const permissions = context.permissions;
  const supabase = await createClient();
  const today = todayInDakar();
  const tomorrow = addDaysToIsoDate(today, 1);
  const tasks: Promise<void>[] = [];

  if (permissions.includes(PERMISSIONS.QUEUE_VIEW)) {
    tasks.push(
      (async () => {
        const { data } = await supabase
          .from("queue_tickets")
          .select("status")
          .eq("ticket_date", today);

        for (const ticket of data ?? []) {
          if (ticket.status === "waiting" || ticket.status === "called") {
            badges.queueWaiting = (badges.queueWaiting ?? 0) + 1;
          }
          if (
            ticket.status === "waiting" ||
            ticket.status === "called" ||
            ticket.status === "in_consultation"
          ) {
            badges.pendingAdmissions = (badges.pendingAdmissions ?? 0) + 1;
          }
        }
      })(),
    );
  }

  if (permissions.includes(PERMISSIONS.APPOINTMENTS_VIEW)) {
    tasks.push(
      (async () => {
        let request = supabase
          .from("appointments")
          .select("status")
          .is("deleted_at", null)
          .gte("starts_at", `${today}T00:00:00.000Z`)
          .lt("starts_at", `${tomorrow}T00:00:00.000Z`);

        if (context.role === "doctor" && doctorId) {
          request = request.eq("doctor_id", doctorId);
        }

        const { data } = await request;
        badges.todayAppointments = (data ?? []).filter(
          (row) => row.status !== "cancelled" && row.status !== "no_show",
        ).length;
      })(),
    );
  }

  if (permissions.includes(PERMISSIONS.INVOICES_VIEW)) {
    tasks.push(
      (async () => {
        const { count } = await supabase
          .from("invoices")
          .select("id", { count: "exact", head: true })
          .gt("balance_xof", 0)
          .in("status", ["unpaid", "partially_paid"]);

        badges.unpaidInvoices = count ?? 0;
      })(),
    );
  }

  if (permissions.includes(PERMISSIONS.LAB_REQUESTS_VIEW)) {
    tasks.push(
      (async () => {
        let request = supabase
          .from("lab_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "completed");

        if (context.role === "doctor" && doctorId) {
          request = request.eq("doctor_id", doctorId);
        }

        const { count } = await request;
        badges.availableLabResults = count ?? 0;
      })(),
    );
  }

  await Promise.allSettled(tasks);

  return badges;
}
