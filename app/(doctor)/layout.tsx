import type { ReactNode } from "react";

import { DashboardShell } from "@/components/shared/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function DoctorLayout({ children }: { children: ReactNode }) {
  const context = await requireRole("doctor");
  return <DashboardShell context={context}>{children}</DashboardShell>;
}
