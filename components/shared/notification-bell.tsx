import Link from "next/link";
import { Bell } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getUnreadNotificationCount } from "@/lib/services/notifications";

/**
 * Cloche de notifications chargée indépendamment (streaming via Suspense) afin
 * de ne pas bloquer le rendu des pages sur une requête de comptage.
 */
export async function NotificationBell() {
  const unread = await getUnreadNotificationCount();

  return (
    <Button asChild variant="ghost" size="icon">
      <Link
        href="/notifications"
        aria-label={unread > 0 ? `Notifications, ${unread} non lues` : "Notifications"}
      >
        <span className="relative">
          <Bell className="size-5" />
          {unread > 0 ? (
            <span className="bg-primary text-primary-foreground absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full text-[10px] font-semibold">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </span>
      </Link>
    </Button>
  );
}
