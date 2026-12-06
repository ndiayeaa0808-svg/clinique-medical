"use client";

import { createBrowserClient } from "@supabase/ssr";

import { assertSupabaseConfigured, publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

export function createClient() {
  assertSupabaseConfigured();
  return createBrowserClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey);
}
