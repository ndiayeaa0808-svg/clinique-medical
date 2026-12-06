import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckCheck, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/actions/notifications";
import { requireAuth } from "@/lib/auth/session";
import { getNotifications } from "@/lib/services/notifications";
import { formatDateTime } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Notifications",
};

const TYPE_LABEL: Record<string, string> = {
  appointment_reminder: "Rappel de rendez-vous",
  appointment_status: "Rendez-vous",
  invoice: "Facturation",
  account: "Compte",
};

export default async function NotificationsPage() {
  await requireAuth();
  const notifications = await getNotifications();
  const unread = notifications.filter((notification) => !notification.is_read).length;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Bell className="text-primary size-5" />
            Notifications
          </h1>
          <p className="text-muted-foreground text-sm">
            {unread > 0
              ? `${unread} notification${unread > 1 ? "s" : ""} non lue${unread > 1 ? "s" : ""}.`
              : "Toutes vos notifications sont lues."}
          </p>
        </div>
        {unread > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <Button type="submit" variant="outline" size="sm">
              <CheckCheck className="size-4" />
              Tout marquer comme lu
            </Button>
          </form>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Boîte de réception</CardTitle>
          <CardDescription>Les 50 notifications les plus récentes.</CardDescription>
        </CardHeader>
        <CardContent>
          {notifications.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune notification.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les rappels et alertes apparaîtront ici.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {notifications.map((notification) => (
                <li
                  key={notification.id}
                  className={`flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0 ${
                    notification.is_read ? "" : "bg-primary/5 -mx-2 rounded-md px-2"
                  }`}
                >
                  <div className="grid min-w-0 gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{notification.title}</span>
                      {notification.is_read ? null : (
                        <>
                          <span className="sr-only">Non lue</span>
                          <span
                            className="bg-primary size-1.5 shrink-0 rounded-full"
                            aria-hidden="true"
                          />
                        </>
                      )}
                    </div>
                    <span className="text-muted-foreground text-xs">
                      {TYPE_LABEL[notification.type] ?? notification.type} ·{" "}
                      {formatDateTime(notification.created_at)}
                    </span>
                    {notification.body ? (
                      <span className="text-muted-foreground text-xs">{notification.body}</span>
                    ) : null}
                    {notification.link ? (
                      <Link
                        href={notification.link}
                        className="text-primary mt-1 flex w-fit items-center gap-1 text-xs font-medium hover:underline"
                      >
                        Ouvrir
                        <ChevronRight className="size-3" />
                      </Link>
                    ) : null}
                  </div>
                  {notification.is_read ? (
                    <span className="text-muted-foreground text-xs">Lue</span>
                  ) : (
                    <form action={markNotificationReadAction}>
                      <input type="hidden" name="id" value={notification.id} />
                      <Button type="submit" variant="outline" size="sm">
                        Marquer comme lu
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
