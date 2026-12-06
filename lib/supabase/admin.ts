import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { getServerEnv, publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Client à privilèges élevés (service_role).
 * Contourne la RLS : usage strictement serveur, jamais importé côté navigateur.
 */
export function createAdminClient() {
  const { SUPABASE_SERVICE_ROLE_KEY } = getServerEnv();

  if (!publicEnv.supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL est requis pour le client administrateur.");
  }

  return createSupabaseClient<Database>(publicEnv.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
