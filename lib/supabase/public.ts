import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Client en lecture seule pour le contenu public (sans cookies de session).
 * Retourne null si Supabase n'est pas configuré, ce qui permet aux pages
 * publiques de s'afficher avec des valeurs de repli plutôt que d'échouer.
 */
export function createPublicClient() {
  if (!publicEnv.supabaseUrl || !publicEnv.supabaseAnonKey) {
    return null;
  }

  return createClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
