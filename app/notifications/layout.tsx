import type { ReactNode } from "react";

import { DashboardShell } from "@/components/shared/dashboard-shell";
import { requireAuth } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function NotificationsLayout({ children }: { children: ReactNode }) {
  const context = await requireAuth();
  return <DashboardShell context={context}>{children}</DashboardShell>;
}
