import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";

import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { AppointmentReminderForm } from "@/components/reception/appointment-reminder-form";
import { ReceptionStatusActions } from "@/components/reception/appointment-status-actions";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requirePermission } from "@/lib/auth/session";
import {
  getReceptionAppointments,
  getReceptionDay,
  type ReceptionAppointment,
} from "@/lib/services/reception";
import {
  addDaysToIsoDate,
  formatDate,
  formatIsoDateLong,
  formatSlotTime,
  isValidIsoDate,
  todayInDakar,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Rendez-vous",
};

type SearchParams = { date?: string; erreur?: string; rappel?: string; rdv?: string };

function sortAllAppointments(
  entries: ReceptionAppointment[],
  today: string,
): ReceptionAppointment[] {
  const todayStart = Date.parse(`${today}T00:00:00.000Z`);
  const upcoming = entries
    .filter((entry) => (Date.parse(entry.starts_at) || 0) >= todayStart)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const past = entries
    .filter((entry) => (Date.parse(entry.starts_at) || 0) < todayStart)
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  return [...upcoming, ...past];
}

export default async function ReceptionPlanningPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("appointments.view");
  const query = await searchParams;
  const today = todayInDakar();
  const filteredDate = query.date && isValidIsoDate(query.date) ? query.date : null;
  const selectedDate = filteredDate ?? today;
  const redirectTo = filteredDate
    ? `/reception/planning?date=${filteredDate}`
    : "/reception/planning";
  const entries = filteredDate
    ? await getReceptionDay(filteredDate)
    : sortAllAppointments(await getReceptionAppointments(), today);

  const active = entries.filter(
    (entry) => entry.status !== "cancelled" && entry.status !== "no_show",
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <CalendarDays className="text-primary size-5" />
            Rendez-vous
          </h1>
          <p className="text-muted-foreground text-sm">
            {filteredDate
              ? "Tous les rendez-vous de la journée, tous praticiens confondus."
              : "Tous les rendez-vous enregistrés, toutes dates confondues."}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button asChild size="sm">
            <Link href="/reception/planning/nouveau">
              <CalendarPlus className="size-4" />
              Nouveau rendez-vous
            </Link>
          </Button>
          <form method="get" className="flex items-end gap-2">
            <div className="grid gap-1">
              <Label htmlFor="date" className="text-xs">
                Filtrer par date
              </Label>
              <Input
                id="date"
                type="date"
                name="date"
                defaultValue={filteredDate ?? ""}
              />
            </div>
            <Button type="submit" variant="outline" size="sm">
              Afficher
            </Button>
          </form>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.rappel ? <FormAlert variant="success" message="Rappel enregistré." /> : null}
      {query.rdv ? (
        <FormAlert variant="success" message="Le rendez-vous a été enregistré." />
      ) : null}

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div className="grid gap-1">
            <CardTitle className="text-base capitalize">
              {filteredDate ? formatIsoDateLong(filteredDate) : "Tous les rendez-vous"}
            </CardTitle>
            <CardDescription>
              {active.length} rendez-vous actif{active.length > 1 ? "s" : ""} sur {entries.length}.
            </CardDescription>
          </div>
          <div className="flex items-center gap-1">
            {filteredDate ? (
              <>
                <Button asChild variant="outline" size="icon" aria-label="Jour précédent">
                  <Link href={`/reception/planning?date=${addDaysToIsoDate(selectedDate, -1)}`}>
                    <ChevronLeft className="size-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/reception/planning?date=${today}`}>Aujourd&apos;hui</Link>
                </Button>
                <Button asChild variant="outline" size="icon" aria-label="Jour suivant">
                  <Link href={`/reception/planning?date=${addDaysToIsoDate(selectedDate, 1)}`}>
                    <ChevronRight className="size-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/reception/planning">Tous les rendez-vous</Link>
                </Button>
              </>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link href={`/reception/planning?date=${today}`}>Aujourd&apos;hui</Link>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">
                {filteredDate ? "Aucun rendez-vous ce jour." : "Aucun rendez-vous enregistré."}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                {filteredDate
                  ? "Sélectionnez une autre date."
                  : "Créez un rendez-vous avec « Nouveau rendez-vous »."}
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[auto_1fr_auto]"
                >
                  <div className="bg-muted grid h-fit w-32 shrink-0 gap-0.5 rounded-md py-1 text-center text-xs font-medium tabular-nums">
                    {!filteredDate ? (
                      <span className="text-foreground">{formatDate(entry.starts_at)}</span>
                    ) : null}
                    <span className="text-sm">
                      {formatSlotTime(entry.starts_at)} – {formatSlotTime(entry.ends_at)}
                    </span>
                  </div>
                  <div className="grid gap-0.5">
                    <span className="text-sm font-medium">
                      {entry.patient
                        ? `${entry.patient.first_name} ${entry.patient.last_name}`
                        : "Patient"}
                      {entry.patient?.patient_number ? (
                        <span className="text-muted-foreground font-normal">
                          {" "}
                          · {entry.patient.patient_number}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {entry.responsibleDoctorName
                        ? `Pris en charge par ${entry.responsibleDoctorName}`
                        : entry.doctorName
                          ? `Prévu avec ${entry.doctorName}`
                          : "Aucun médecin désigné"}
                      {entry.specialtyName ? ` · ${entry.specialtyName}` : ""}
                      {entry.serviceName ? ` · ${entry.serviceName}` : ""}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <AppointmentStatusBadge status={entry.status} />
                      {entry.reason ? (
                        <span className="text-muted-foreground text-xs">{entry.reason}</span>
                      ) : null}
                    </div>
                    <AppointmentReminderForm
                      appointmentId={entry.id}
                      redirectTo={redirectTo}
                      phone={entry.patient?.phone ?? null}
                      patientFirstName={entry.patient?.first_name ?? "patient"}
                      doctorName={entry.doctorName}
                      startsAt={entry.starts_at}
                      reminder={entry.lastReminder}
                    />
                  </div>
                  <div className="md:justify-self-end">
                    <ReceptionStatusActions
                      appointmentId={entry.id}
                      status={entry.status}
                      redirectTo={redirectTo}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
