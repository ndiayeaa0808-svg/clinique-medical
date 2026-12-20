import "server-only";

import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { assertSupabaseConfigured, publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Un seul client Supabase par requête : évite de relire les cookies et de
 * reconstruire le client à chaque appel de service.
 */
export const createClient = cache(async () => {
  assertSupabaseConfigured();
  const cookieStore = await cookies();

  return createServerClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Appelé depuis un Server Component en lecture seule : sans effet.
          // Le rafraîchissement de session est géré par le proxy.
        }
      },
    },
  });
});
