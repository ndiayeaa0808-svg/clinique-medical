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
        // Comptages serveur (head) : aucune ligne de ticket n'est transférée.
        const [waitingResult, pendingResult] = await Promise.all([
          supabase
            .from("queue_tickets")
            .select("id", { count: "exact", head: true })
            .eq("ticket_date", today)
            .in("status", ["waiting", "called"]),
          supabase
            .from("queue_tickets")
            .select("id", { count: "exact", head: true })
            .eq("ticket_date", today)
            .in("status", ["waiting", "called", "in_consultation"]),
        ]);
        badges.queueWaiting = waitingResult.count ?? 0;
        badges.pendingAdmissions = pendingResult.count ?? 0;
      })(),
    );
  }

  if (permissions.includes(PERMISSIONS.APPOINTMENTS_VIEW)) {
    tasks.push(
      (async () => {
        void doctorId;
        const { count } = await supabase
          .from("appointments")
          .select("id", { count: "exact", head: true })
          .is("deleted_at", null)
          .gte("starts_at", `${today}T00:00:00.000Z`)
          .lt("starts_at", `${tomorrow}T00:00:00.000Z`)
          .neq("status", "cancelled")
          .neq("status", "no_show");
        badges.todayAppointments = count ?? 0;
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
        const { count } = await supabase
          .from("lab_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "results_available");
        badges.availableLabResults = count ?? 0;
      })(),
    );
  }

  await Promise.allSettled(tasks);

  return badges;
}
