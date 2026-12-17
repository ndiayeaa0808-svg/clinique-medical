import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requirePermission } from "@/lib/auth/session";
import { getCurrentDoctor, getDoctorAgenda } from "@/lib/services/doctor";
import {
  addDaysToIsoDate,
  formatIsoDateLong,
  formatSlotTime,
  isValidIsoDate,
  todayInDakar,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Agenda",
};

type AgendaSearchParams = { date?: string; erreur?: string };

export default async function DoctorAgendaPage({
  searchParams,
}: {
  searchParams: Promise<AgendaSearchParams>;
}) {
  await requirePermission("appointments.view");
  const doctor = await getCurrentDoctor();
  const params = await searchParams;
  const today = todayInDakar();
  const selectedDate = params.date && isValidIsoDate(params.date) ? params.date : today;
  const previous = addDaysToIsoDate(selectedDate, -1);
  const next = addDaysToIsoDate(selectedDate, 1);

  const entries = await getDoctorAgenda(
    doctor?.id ?? "",
    `${selectedDate}T00:00:00.000Z`,
    `${addDaysToIsoDate(selectedDate, 1)}T00:00:00.000Z`,
  );

  const activeEntries = entries.filter(
    (entry) => entry.status !== "cancelled" && entry.status !== "no_show",
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Agenda commun</h1>
          <p className="text-muted-foreground text-sm">
            Tous les rendez-vous de la clinique, classés par heure. Le médecin prévu et la prise en
            charge sont indiqués.
          </p>
        </div>
        <form method="get" className="flex items-end gap-2">
          <div className="grid gap-1">
            <Label htmlFor="date" className="text-xs">
              Choisir une date
            </Label>
            <Input id="date" type="date" name="date" defaultValue={selectedDate} />
          </div>
          <Button type="submit" variant="outline" size="sm">
            Afficher
          </Button>
        </form>
      </div>

      {params.erreur ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm"
        >
          {params.erreur}
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div className="grid gap-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="text-primary size-4" />
              <span className="capitalize">{formatIsoDateLong(selectedDate)}</span>
            </CardTitle>
            <CardDescription>
              {activeEntries.length} rendez-vous planifié{activeEntries.length > 1 ? "s" : ""}.
            </CardDescription>
          </div>
          <div className="flex items-center gap-1">
            <Button asChild variant="outline" size="icon" aria-label="Jour précédent">
              <Link href={`/medecin/agenda?date=${previous}`}>
                <ChevronLeft className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/medecin/agenda?date=${today}`}>Aujourd&apos;hui</Link>
            </Button>
            <Button asChild variant="outline" size="icon" aria-label="Jour suivant">
              <Link href={`/medecin/agenda?date=${next}`}>
                <ChevronRight className="size-4" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun rendez-vous ce jour.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Sélectionnez une autre date pour consulter les rendez-vous de la clinique.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <span className="bg-muted w-16 rounded-md py-1 text-center text-sm font-medium tabular-nums">
                      {formatSlotTime(entry.starts_at)} – {formatSlotTime(entry.ends_at)}
                    </span>
                    <div className="grid gap-0.5">
                      <Link
                        href={`/medecin/rendez-vous/${entry.id}`}
                        className="text-sm font-medium hover:underline"
                      >
                        {entry.patient
                          ? `${entry.patient.first_name} ${entry.patient.last_name}`
                          : "Patient"}
                      </Link>
                      <span className="text-muted-foreground text-xs">
                        {entry.serviceName ?? "Consultation"}
                        {entry.patient?.patient_number
                          ? ` · ${entry.patient.patient_number}`
                          : ""}
                        {entry.reason ? ` · ${entry.reason}` : ""}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {entry.responsibleDoctorName
                          ? `Pris en charge par ${entry.responsibleDoctorName}`
                          : `Prévu avec ${entry.doctorName ?? "un médecin"}`}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <AppointmentStatusBadge status={entry.status} />
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/medecin/rendez-vous/${entry.id}`}>Détails</Link>
                    </Button>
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
