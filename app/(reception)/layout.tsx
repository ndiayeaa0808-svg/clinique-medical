import type { ReactNode } from "react";

import { DashboardShell } from "@/components/shared/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ReceptionLayout({ children }: { children: ReactNode }) {
  const context = await requireRole(["receptionist", "admin"]);
  return <DashboardShell context={context}>{children}</DashboardShell>;
}
