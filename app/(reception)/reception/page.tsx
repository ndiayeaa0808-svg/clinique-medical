import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Search, TicketPlus, UserPlus, Users } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { GuichetRegisterForm } from "@/components/reception/guichet-register-form";
import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getQueueBoard } from "@/lib/services/queue";
import {
  getActiveServices,
  getDoctorServiceMap,
  getPublicDoctors,
} from "@/lib/services/public";
import { formatIsoDateLong, formatSlotTime, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Guichet",
};

type SearchParams = { erreur?: string };

const ACTIVE_STATUSES = new Set(["waiting", "called", "in_consultation"]);

export default async function ReceptionDashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("queue.view");
  const query = await searchParams;
  const today = todayInDakar();

  const [services, doctors, doctorIdsByService, queue] = await Promise.all([
    getActiveServices(),
    getPublicDoctors(),
    getDoctorServiceMap(),
    getQueueBoard(today),
  ]);

  const doctorNameById = new Map(
    doctors.map((doctor) => [doctor.id, `Dr ${doctor.first_name} ${doctor.last_name}`]),
  );

  const serviceOptions = services.map((service) => ({
    id: service.id,
    name: service.name,
    price_xof: service.price_xof,
    doctors: (doctorIdsByService[service.id] ?? [])
      .map((doctorId) => ({
        id: doctorId,
        name: doctorNameById.get(doctorId) ?? "Médecin",
      }))
      .filter((doctor) => doctorNameById.has(doctor.id)),
  }));

  const canRegister =
    session.permissions.includes("patients.create") &&
    session.permissions.includes("invoices.create") &&
    session.permissions.includes("queue.ticket.create");

  const activeTickets = queue.tickets.filter((ticket) => ACTIVE_STATUSES.has(ticket.status));

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Guichet</h1>
          <p className="text-muted-foreground text-sm">
            Enregistrez un arrivant et son service, puis imprimez son ticket d&apos;attente ou son
            reçu. <span className="capitalize">{formatIsoDateLong(today)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/guichet">
              <Search className="size-4" />
              Patient déjà enregistré
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/file-attente">
              <Clock className="size-4" />
              File d&apos;attente
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/reception/planning">Rendez-vous</Link>
          </Button>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="text-primary size-4" />
              Étape 1 · Enregistrer le patient
            </CardTitle>
            <CardDescription>
              Identité du patient et service souhaité. Le médecin du service est affiché
              automatiquement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canRegister ? (
              <GuichetRegisterForm services={serviceOptions} />
            ) : (
              <p className="text-muted-foreground text-sm">
                Vous n&apos;avez pas les droits nécessaires pour enregistrer un arrivant.
              </p>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="text-primary size-4" />
                Patients en attente
              </CardTitle>
              <CardDescription>
                {activeTickets.length} patient{activeTickets.length > 1 ? "s" : ""} dans le circuit.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activeTickets.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucun patient en attente pour le moment.
                </p>
              ) : (
                <ul className="divide-y">
                  {activeTickets.slice(0, 6).map((ticket) => (
                    <li
                      key={ticket.id}
                      className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="bg-primary/10 text-primary w-14 rounded-md py-0.5 text-center text-xs font-semibold tabular-nums">
                          {ticket.ticket_number}
                        </span>
                        <div className="grid min-w-0 gap-0.5">
                          <span className="truncate text-sm font-medium">
                            {ticket.patient
                              ? `${ticket.patient.first_name} ${ticket.patient.last_name}`
                              : "Patient"}
                          </span>
                          <span className="text-muted-foreground truncate text-xs">
                            {ticket.serviceName ?? "Service non précisé"} ·{" "}
                            {formatSlotTime(ticket.issued_at)}
                          </span>
                        </div>
                      </div>
                      <QueueStatusBadge status={ticket.status} />
                    </li>
                  ))}
                </ul>
              )}
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link href="/reception/file-attente">
                  <TicketPlus className="size-4" />
                  Voir toute la file
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="text-primary size-4" />
                Dossiers patients
              </CardTitle>
              <CardDescription>
                Retrouvez un dossier existant et imprimez toutes ses factures.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild size="sm" variant="outline">
                <Link href="/reception/patients">Ouvrir l&apos;onglet Patients</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
