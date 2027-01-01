"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { HeartPulse, LogOut, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { BreadcrumbNav } from "@/components/shared/breadcrumb-nav";
import { SidebarNav } from "@/components/shared/sidebar-nav";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/lib/auth/actions";
import { prefetchOfflineClinicLogo } from "@/lib/offline/clinic-logo";
import type { NavBadges, NavItem } from "@/lib/permissions/navigation";
import { cn } from "@/lib/utils";

const COLLAPSED_STORAGE_KEY = "cm-sidebar-collapsed";
const COLLAPSED_CHANGE_EVENT = "cm-sidebar-collapsed-change";

function subscribeCollapsed(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(COLLAPSED_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(COLLAPSED_CHANGE_EVENT, callback);
  };
}

function getCollapsedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getCollapsedServerSnapshot(): boolean {
  return false;
}

function setCollapsedPreference(next: boolean) {
  try {
    window.localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? "1" : "0");
  } catch {
    // Ignore les erreurs de quota / navigation privée.
  }
  window.dispatchEvent(new Event(COLLAPSED_CHANGE_EVENT));
}

function UserAvatar({ avatarUrl, fallback }: { avatarUrl: string | null; fallback: string }) {
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={avatarUrl} alt="" className="size-8 shrink-0 rounded-full border object-cover" />
    );
  }

  return (
    <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
      {fallback}
    </span>
  );
}

export function DashboardChrome({
  items,
  badges,
  clinicName,
  clinicLogoUrl,
  fullName,
  userInitials,
  roleLabel,
  avatarUrl,
  headerActions,
  children,
}: {
  items: readonly NavItem[];
  badges: NavBadges;
  clinicName: string;
  clinicLogoUrl: string | null;
  fullName: string;
  userInitials: string;
  roleLabel: string;
  avatarUrl: string | null;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    getCollapsedSnapshot,
    getCollapsedServerSnapshot,
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    void prefetchOfflineClinicLogo(clinicLogoUrl);
  }, [clinicLogoUrl]);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  function closeMobile() {
    setMobileOpen(false);
  }

  return (
    <div className="bg-muted/30 min-h-screen">
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Fermer le menu"
          onClick={closeMobile}
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
        />
      ) : null}

      <aside
        data-print-hide
        aria-label="Navigation latérale"
        className={cn(
          "bg-card fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r shadow-xl transition-[transform,width] duration-200 ease-out md:z-20 md:shadow-none",
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          collapsed ? "md:w-[4.5rem]" : "md:w-64",
        )}
      >
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b px-4",
            collapsed && "md:justify-center md:px-2",
          )}
        >
          <Link
            href="/"
            onClick={closeMobile}
            title={clinicName}
            className="flex min-w-0 items-center gap-2.5 font-semibold"
          >
            {clinicLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clinicLogoUrl}
                alt=""
                className="size-8 shrink-0 rounded-lg border object-cover"
              />
            ) : (
              <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg">
                <HeartPulse className="size-5" />
              </span>
            )}
            <span className={cn("truncate text-[15px] leading-tight", collapsed && "md:hidden")}>
              {clinicName}
            </span>
          </Link>
        </div>

        <div className="flex-1 overflow-x-hidden overflow-y-auto px-3 py-3">
          <SidebarNav
            items={items}
            badges={badges}
            collapsed={collapsed}
            onNavigate={closeMobile}
            label="Navigation principale"
          />
        </div>

        <div className={cn("border-t p-3", collapsed && "md:hidden")}>
          <div className="flex items-center gap-1.5">
            <Link
              href="/profil"
              onClick={closeMobile}
              title="Mon profil"
              className="hover:bg-accent flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 transition-colors"
            >
              <UserAvatar avatarUrl={avatarUrl} fallback={userInitials} />
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate text-sm leading-tight font-medium">{fullName}</span>
                <span className="text-muted-foreground truncate text-xs leading-tight">
                  {roleLabel}
                </span>
              </span>
            </Link>
            <form action={signOutAction} data-offline-skip>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                aria-label="Se déconnecter"
                title="Se déconnecter"
                className="text-muted-foreground hover:text-destructive"
              >
                <LogOut className="size-4" />
              </Button>
            </form>
          </div>
        </div>

        {collapsed ? (
          <div className="hidden border-t p-2 md:flex md:flex-col md:items-center md:gap-1.5">
            <Link
              href="/profil"
              onClick={closeMobile}
              title={`${fullName} · Mon profil`}
              aria-label="Mon profil"
              className="hover:bg-accent rounded-full p-0.5 transition-colors"
            >
              <UserAvatar avatarUrl={avatarUrl} fallback={userInitials} />
            </Link>
            <form action={signOutAction} data-offline-skip>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                aria-label="Se déconnecter"
                title="Se déconnecter"
                className="text-muted-foreground hover:text-destructive size-8"
              >
                <LogOut className="size-4" />
              </Button>
            </form>
          </div>
        ) : null}
      </aside>

      <div
        className={cn(
          "flex min-h-screen flex-col transition-[padding] duration-200 ease-out",
          collapsed ? "md:pl-[4.5rem]" : "md:pl-64",
        )}
      >
        <header
          data-print-hide
          className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-10 flex h-14 items-center gap-1.5 border-b px-3 backdrop-blur md:gap-2 md:px-4"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Ouvrir le menu"
          >
            <Menu className="size-5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden md:inline-flex"
            onClick={() => setCollapsedPreference(!collapsed)}
            aria-label={collapsed ? "Déployer le menu" : "Réduire le menu"}
            aria-expanded={!collapsed}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-5" />
            ) : (
              <PanelLeftClose className="size-5" />
            )}
          </Button>

          <BreadcrumbNav />

          <div className="ml-auto flex items-center gap-1 sm:gap-2">{headerActions}</div>
        </header>

        <main id="contenu" className="print-reset mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
