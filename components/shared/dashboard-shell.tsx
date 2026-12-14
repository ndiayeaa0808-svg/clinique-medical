import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Bell, HeartPulse, LogOut } from "lucide-react";

import { BreadcrumbNav } from "@/components/shared/breadcrumb-nav";
import { GlobalSearch } from "@/components/shared/global-search";
import { InstallAppButton } from "@/components/shared/install-app-button";
import { NotificationBell } from "@/components/shared/notification-bell";
import { SessionInactivity } from "@/components/shared/session-inactivity";
import { SessionRefresh } from "@/components/shared/session-refresh";
import { SidebarNav } from "@/components/shared/sidebar-nav";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/lib/auth/actions";
import type { SessionContext } from "@/lib/auth/session";
import { navForRole } from "@/lib/permissions/navigation";
import { ROLE_LABEL } from "@/lib/permissions/roles";

export async function DashboardShell({
  context,
  children,
}: {
  context: SessionContext;
  children: ReactNode;
}) {
  const items = navForRole(context.role, context.permissions);
  const fullName =
    `${context.profile.first_name} ${context.profile.last_name}`.trim() || context.profile.email;

  return (
    <div className="bg-muted/30 min-h-screen">
      <SessionInactivity timeoutMinutes={30} />
      <SessionRefresh />
      <a
        href="#contenu"
        className="bg-primary text-primary-foreground sr-only rounded-md px-4 py-2 text-sm focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Aller au contenu principal
      </a>
      <aside
        data-print-hide
        className="bg-background fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r md:flex"
      >
        <div className="flex h-14 items-center border-b px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <HeartPulse className="text-primary size-5" />
            <span className="truncate">[NOM_CLINIQUE]</span>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav items={items} label="Navigation principale" />
        </div>
        <div className="border-t p-3">
          <p className="truncate px-3 text-sm font-medium">{fullName}</p>
          <p className="text-muted-foreground px-3 text-xs">{ROLE_LABEL[context.role]}</p>
        </div>
      </aside>

      <div className="md:pl-64">
        <header
          data-print-hide
          className="bg-background sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b px-4"
        >
          <Link href="/" className="flex items-center gap-2 font-semibold md:hidden">
            <HeartPulse className="text-primary size-5" />
            <span className="truncate">[NOM_CLINIQUE]</span>
          </Link>
          <BreadcrumbNav />
          <div className="ml-auto flex items-center gap-3">
            <GlobalSearch role={context.role} />
            <InstallAppButton />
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
            <div className="hidden text-right sm:block">
              <p className="text-sm leading-tight font-medium">{fullName}</p>
              <p className="text-muted-foreground text-xs">{ROLE_LABEL[context.role]}</p>
            </div>
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                <LogOut className="size-4" />
                <span className="hidden sm:inline">Déconnexion</span>
              </Button>
            </form>
          </div>
        </header>

        <div data-print-hide className="bg-background border-b p-2 md:hidden">
          <SidebarNav items={items} orientation="horizontal" label="Navigation mobile" />
        </div>

        <main id="contenu" className="print-reset mx-auto w-full max-w-6xl p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
