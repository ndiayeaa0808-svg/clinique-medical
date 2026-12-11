"use server";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type SlotsResult = { slots: string[]; error: string | null };

/**
 * Charge les créneaux disponibles pour un praticien et une prestation à une
 * date donnée, sans recharger la page (utilisé par le rendez-vous express).
 */
export async function fetchAvailableSlotsAction(input: {
  doctorId: string;
  serviceId: string;
  date: string;
}): Promise<SlotsResult> {
  const session = await getSessionContext();
  if (!session || !session.permissions.includes("appointments.create")) {
    return { slots: [], error: "Vous n'avez pas les droits nécessaires pour cette action." };
  }

  if (
    !UUID_PATTERN.test(input.doctorId) ||
    !UUID_PATTERN.test(input.serviceId) ||
    !DATE_PATTERN.test(input.date)
  ) {
    return { slots: [], error: "Sélection invalide." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_available_slots", {
    p_doctor_id: input.doctorId,
    p_service_id: input.serviceId,
    p_date: input.date,
  });

  if (error) {
    return { slots: [], error: "Impossible de charger les créneaux." };
  }

  return { slots: data ?? [], error: null };
}
