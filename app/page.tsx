import { redirect } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/env";
import {
  ACCESS_DENIED_ROUTE,
  isStaffRole,
  pickPrimaryRole,
  ROLE_HOME,
} from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  if (!isSupabaseConfigured()) {
    redirect("/connexion");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/connexion");
  }

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("is_active", true);

  const role = pickPrimaryRole((roleRows ?? []).map((row) => row.role));

  if (!isStaffRole(role)) {
    redirect(ACCESS_DENIED_ROUTE);
  }

  redirect(ROLE_HOME[role]);
}
