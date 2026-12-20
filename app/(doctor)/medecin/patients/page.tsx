import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Clock, Users } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { DoctorProfileRequired } from "@/components/doctor/doctor-profile-required";
import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { CompleteTicketButton } from "@/components/shared/complete-ticket-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getCurrentDoctor, getDoctorPatients } from "@/lib/services/doctor";
import { getDoctorQueueTickets } from "@/lib/services/queue";
import { formatDate, formatSlotTime, initials, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Patients de la clinique",
};

type SearchParams = { erreur?: string };

export default async function DoctorPatientsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("patients.view");
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <DoctorProfileRequired
        title="Patients de la clinique"
        description="Tous les patients suivis dans la clinique, partagés entre les médecins."
        icon={Users}
      />
    );
  }

  const patients = await getDoctorPatients(doctor.id);
  const query = await searchParams;
  const today = todayInDakar();
  const queueTickets = await getDoctorQueueTickets(doctor.id, today);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Users className="text-primary size-5" />
          Patients de la clinique
        </h1>
        <p className="text-muted-foreground text-sm">
          Tous les patients suivis dans la clinique, partagés entre les médecins.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="size-4" />
            File d&apos;attente ({queueTickets.length})
          </CardTitle>
          <CardDescription>
            Patients enregistrés au guichet de la clinique. Cliquez sur « Terminer » à la fin de la
            consultation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {queueTickets.length === 0 ? (
            <p className="text-muted-foreground py-2 text-sm">Aucun patient en attente.</p>
          ) : (
            <ul className="divide-y">
              {queueTickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <span className="bg-primary/10 text-primary flex h-9 min-w-14 items-center justify-center rounded-md px-2 text-sm font-semibold tabular-nums">
                      {ticket.ticket_number}
                    </span>
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">
                        {ticket.patient
                          ? `${ticket.patient.first_name} ${ticket.patient.last_name}`
                          : "Patient"}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {ticket.serviceName ?? "Service non précisé"} · arrivé à{" "}
                        {formatSlotTime(ticket.issued_at)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <QueueStatusBadge status={ticket.status} />
                    <CompleteTicketButton ticketId={ticket.id} redirectTo="/medecin/patients" />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {patients.length === 0 ? (
        <Card>
          <CardContent className="py-6">
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun patient pour le moment.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les patients de la clinique apparaîtront ici dès leur premier rendez-vous.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-0">
            <ul className="divide-y">
              {patients.map(({ patient, lastVisit, upcoming, consultationCount }) => (
                <li key={patient.id}>
                  <Link
                    href={`/medecin/patients/${patient.id}`}
                    className="hover:bg-accent -mx-2 flex items-center gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                      {initials(patient.first_name, patient.last_name)}
                    </span>
                    <div className="grid flex-1 gap-0.5">
                      <span className="text-sm font-medium">
                        {patient.first_name} {patient.last_name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {patient.patient_number}
                        {patient.phone ? ` · ${patient.phone}` : ""}
                        {lastVisit ? ` · dernier RDV ${formatDate(lastVisit)}` : ""}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {consultationCount} consultation{consultationCount > 1 ? "s" : ""}
                        {upcoming > 0 ? ` · ${upcoming} à venir` : ""}
                      </span>
                    </div>
                    <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div>
        <Button asChild variant="outline" size="sm">
          <Link href="/medecin/agenda">Voir l&apos;agenda</Link>
        </Button>
      </div>
    </div>
  );
}
