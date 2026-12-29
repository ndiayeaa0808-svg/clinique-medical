import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Clock, UserPlus } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { LiveQueueActiveTitle, LiveQueueCountsCards } from "@/components/reception/live-queue-summary";
import { LiveQueueList } from "@/components/reception/live-queue-tickets";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getQueueBoard } from "@/lib/services/queue";
import { formatIsoDateLong, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Accueil et file d'attente",
};

type SearchParams = { erreur?: string; ok?: string };

export default async function ReceptionQueuePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("queue.view");
  const query = await searchParams;
  const today = todayInDakar();
  const { tickets, counts, active } = await getQueueBoard(today);
  const redirectTo = "/reception/file-attente";
  const canManage = session.permissions.includes("queue.manage");
  const canCreate = session.permissions.includes("queue.ticket.create");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Clock className="text-primary size-5" />
            Accueil et file d&apos;attente
          </h1>
          <p className="text-muted-foreground text-sm capitalize">{formatIsoDateLong(today)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreate ? (
            <Button asChild size="sm">
              <Link href="/reception">
                <UserPlus className="size-4" />
                Accueillir un patient
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/planning">
              <CalendarDays className="size-4" />
              Planning
            </Link>
          </Button>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.ok ? <FormAlert variant="success" message={query.ok} /> : null}

      <LiveQueueCountsCards counts={counts} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            <LiveQueueActiveTitle base={active} />
          </CardTitle>
          <CardDescription>
            Tickets du jour, dans l&apos;ordre d&apos;arrivée. Le ticket d&apos;accueil est distinct du
            ticket de caisse.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LiveQueueList
            tickets={tickets}
            canManage={canManage}
            redirectTo={redirectTo}
            emptyTitle="Aucun ticket aujourd'hui."
            emptyDescription="Enregistrez un arrivant depuis l'accueil & guichet pour lui attribuer un ticket."
          />
        </CardContent>
      </Card>
    </div>
  );
}
