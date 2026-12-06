import type { ReactNode } from "react";

import { DashboardShell } from "@/components/shared/dashboard-shell";
import { requirePermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ArchivesLayout({ children }: { children: ReactNode }) {
  const context = await requirePermission("archives.view");
  return <DashboardShell context={context}>{children}</DashboardShell>;
}
