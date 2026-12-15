import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ClipboardList, FileText, Phone, UserRound } from "lucide-react";

import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  startConsultationFormAction,
  updateAppointmentStatusFormAction,
} from "@/lib/actions/doctor";
import { requirePermission } from "@/lib/auth/session";
import { getDoctorAppointmentDetail } from "@/lib/services/doctor";
import { formatDate, formatSlotTime } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Rendez-vous",
};

function StatusButton({
  appointmentId,
  redirectTo,
  status,
  label,
  variant = "outline",
}: {
  appointmentId: string;
  redirectTo: string;
  status: "confirmed" | "checked_in" | "completed" | "cancelled" | "no_show";
  label: string;
  variant?: "default" | "outline" | "destructive" | "secondary";
}) {
  return (
    <form action={updateAppointmentStatusFormAction}>
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>
        {label}
      </Button>
    </form>
  );
}

export default async function DoctorAppointmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("appointments.view");
  const { id } = await params;
  const detail = await getDoctorAppointmentDetail(id);

  if (!detail) {
    notFound();
  }

  const { appointment, patient, serviceName, consultation, history } = detail;
  const redirectTo = `/medecin/rendez-vous/${appointment.id}`;
  const isClosed = appointment.status === "cancelled" || appointment.status === "no_show";

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/medecin/agenda">
            <ChevronLeft className="size-4" />
            Agenda
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              Rendez-vous du {formatDate(appointment.starts_at)}
            </h1>
            <p className="text-muted-foreground text-sm">
              {formatSlotTime(appointment.starts_at)} – {formatSlotTime(appointment.ends_at)}
              {serviceName ? ` · ${serviceName}` : ""}
            </p>
          </div>
          <AppointmentStatusBadge status={appointment.status} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRound className="text-primary size-4" />
              Patient
            </CardTitle>
            <CardDescription>Informations administratives et motif.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {patient ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid gap-0.5">
                    <Link
                      href={`/medecin/patients/${patient.id}`}
                      className="font-medium hover:underline"
                    >
                      {patient.first_name} {patient.last_name}
                    </Link>
                    <span className="text-muted-foreground text-xs">
                      {patient.patient_number} ·{" "}
                      {patient.sex === "F"
                        ? "Féminin"
                        : patient.sex === "M"
                          ? "Masculin"
                          : "Sexe non renseigné"}
                      {patient.date_of_birth ? ` · né(e) le ${formatDate(patient.date_of_birth)}` : ""}
                    </span>
                  </div>
                  {patient.phone ? (
                    <Button asChild variant="outline" size="sm">
                      <a href={`tel:${patient.phone}`}>
                        <Phone className="size-4" />
                        {patient.phone}
                      </a>
                    </Button>
                  ) : null}
                </div>
                <div className="bg-muted/40 grid gap-1 rounded-md p-3">
                  <span className="text-muted-foreground text-xs">Motif de consultation</span>
                  <span>{appointment.reason ?? "Non renseigné"}</span>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">Patient introuvable.</p>
            )}
            {appointment.notes_admin ? (
              <div className="grid gap-1">
                <span className="text-muted-foreground text-xs">Notes internes</span>
                <span>{appointment.notes_admin}</span>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Actions</CardTitle>
            <CardDescription>Faire avancer le parcours du patient.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {appointment.status === "pending" ? (
              <StatusButton
                appointmentId={appointment.id}
                redirectTo={redirectTo}
                status="confirmed"
                label="Confirmer"
                variant="default"
              />
            ) : null}

            {appointment.status === "confirmed" ? (
              <StatusButton
                appointmentId={appointment.id}
                redirectTo={redirectTo}
                status="checked_in"
                label="Marquer comme arrivé"
              />
            ) : null}

            {!isClosed && appointment.status !== "completed" ? (
              consultation ? (
                <Button asChild size="sm">
                  <Link href={`/medecin/consultations/${consultation.id}`}>
                    <ClipboardList className="size-4" />
                    Ouvrir la consultation
                  </Link>
                </Button>
              ) : (
                <form action={startConsultationFormAction}>
                  <input type="hidden" name="appointmentId" value={appointment.id} />
                  <input type="hidden" name="redirectTo" value={redirectTo} />
                  <Button type="submit" size="sm" className="w-full">
                    <ClipboardList className="size-4" />
                    Démarrer la consultation
                  </Button>
                </form>
              )
            ) : null}

            {consultation ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/medecin/consultations/${consultation.id}`}>
                  <FileText className="size-4" />
                  Voir la consultation
                </Link>
              </Button>
            ) : null}

            {appointment.status === "checked_in" || appointment.status === "in_consultation" ? (
              <StatusButton
                appointmentId={appointment.id}
                redirectTo={redirectTo}
                status="completed"
                label="Marquer comme terminé"
              />
            ) : null}

            {!isClosed && appointment.status !== "completed" ? (
              <>
                <StatusButton
                  appointmentId={appointment.id}
                  redirectTo={redirectTo}
                  status="no_show"
                  label="Patient absent"
                  variant="secondary"
                />
                <StatusButton
                  appointmentId={appointment.id}
                  redirectTo={redirectTo}
                  status="cancelled"
                  label="Annuler le rendez-vous"
                  variant="destructive"
                />
              </>
            ) : null}

            {appointment.status === "completed" || isClosed ? (
              <p className="text-muted-foreground text-xs">
                Ce rendez-vous est clôturé. Aucune action supplémentaire.
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Historique du statut</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun historique enregistré.</p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {history.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground w-40 text-xs">
                    {formatDate(entry.created_at)} · {formatSlotTime(entry.created_at)}
                  </span>
                  <span>
                    {entry.from_status ? (
                      <AppointmentStatusBadge status={entry.from_status} />
                    ) : (
                      "Création"
                    )}
                  </span>
                  <span className="text-muted-foreground">→</span>
                  <AppointmentStatusBadge status={entry.to_status} />
                  {entry.reason ? (
                    <span className="text-muted-foreground text-xs">{entry.reason}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
