import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Vérifie le code PIN de sécurité de la clinique. Retourne false si aucun code
 * n'est configuré : les actions destructives doivent alors être bloquées.
 */
export async function verifyClinicPin(pin: string): Promise<boolean> {
  if (!/^\d{4,6}$/.test(pin.trim())) {
    return false;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_clinic_pin", {
    p_pin: pin.trim(),
  });

  return !error && data === true;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}
