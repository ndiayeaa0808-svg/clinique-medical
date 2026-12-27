import { Suspense } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

import { ClinicRealtimeRefresh } from "@/components/shared/clinic-realtime-refresh";
import { DashboardChrome } from "@/components/shared/dashboard-chrome";
import { GlobalSearch } from "@/components/shared/global-search";
import { InstallAppButton } from "@/components/shared/install-app-button";
import { NotificationBell } from "@/components/shared/notification-bell";
import { OfflineSessionBridge } from "@/components/shared/offline-session-bridge";
import { SessionKeepAlive } from "@/components/shared/session-keepalive";
import { SessionRefresh } from "@/components/shared/session-refresh";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import type { SessionContext } from "@/lib/auth/session";
import { navForRole } from "@/lib/permissions/navigation";
import { ROLE_LABEL } from "@/lib/permissions/roles";
import { getCurrentDoctor } from "@/lib/services/doctor";
import { getClinicSettings } from "@/lib/services/public";
import { getSidebarBadges } from "@/lib/services/sidebar-data";
import { initials } from "@/lib/utils/format";

export async function DashboardShell({
  context,
  children,
}: {
  context: SessionContext;
  children: React.ReactNode;
}) {
  const needsDoctorProfile = context.role === "doctor" || context.role === "admin";
  const [doctor, clinic, badges] = await Promise.all([
    needsDoctorProfile ? getCurrentDoctor() : Promise.resolve(null),
    getClinicSettings(),
    getSidebarBadges(context),
  ]);
  const items = navForRole(context.role, context.permissions, {
    hasDoctorProfile: needsDoctorProfile ? Boolean(doctor) : undefined,
  });

  const fullName =
    `${context.profile.first_name} ${context.profile.last_name}`.trim() || context.profile.email;
  const userInitials =
    initials(context.profile.first_name, context.profile.last_name) ||
    context.profile.email.slice(0, 2).toUpperCase();

  const headerActions = (
    <>
      <GlobalSearch role={context.role} />
      <InstallAppButton compact />
      <ThemeToggle />
      <Suspense
        fallback={
          <Button asChild variant="ghost" size="icon">
            <Link href="/notifications" aria-label="Notifications">
              <Bell className="size-5" />
            </Link>
          </Button>
        }
      >
        <NotificationBell />
      </Suspense>
    </>
  );

  return (
    <>
      <SessionKeepAlive />
      <SessionRefresh />
      <OfflineSessionBridge
        scope={{
          userId: context.user.id,
          clinicId: context.profile.clinic_id,
          role: context.role,
          fullName,
          permissions: [...context.permissions],
        }}
      />
      {context.role === "doctor" ? <ClinicRealtimeRefresh /> : null}
      <a
        href="#contenu"
        className="bg-primary text-primary-foreground sr-only rounded-md px-4 py-2 text-sm focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Aller au contenu principal
      </a>
      <DashboardChrome
        items={items}
        badges={badges}
        clinicName={clinic.name}
        clinicLogoUrl={clinic.logo_url}
        fullName={fullName}
        userInitials={userInitials}
        roleLabel={ROLE_LABEL[context.role]}
        avatarUrl={context.profile.avatar_url}
        headerActions={headerActions}
      >
        {children}
      </DashboardChrome>
    </>
  );
}
