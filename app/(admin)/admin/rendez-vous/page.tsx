import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { AppointmentReminderForm } from "@/components/reception/appointment-reminder-form";
import { ReceptionStatusActions } from "@/components/reception/appointment-status-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/appointments/status";
import { requirePermission } from "@/lib/auth/session";
import { getReceptionDay } from "@/lib/services/reception";
import {
  addDaysToIsoDate,
  formatIsoDateLong,
  formatSlotTime,
  isValidIsoDate,
  todayInDakar,
} from "@/lib/utils/format";
import type { AppointmentStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Rendez-vous",
};

const STATUSES = Object.keys(APPOINTMENT_STATUS_LABEL) as AppointmentStatus[];

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = { date?: string; statut?: string; erreur?: string; rappel?: string };

function withParams(date: string, statut?: string): string {
  const params = new URLSearchParams({ date });
  if (statut) {
    params.set("statut", statut);
  }
  return `/admin/rendez-vous?${params.toString()}`;
}

export default async function AdminAppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("appointments.view");
  const query = await searchParams;
  const today = todayInDakar();
  const selectedDate = query.date && isValidIsoDate(query.date) ? query.date : today;
  const selectedStatus =
    query.statut && STATUSES.includes(query.statut as AppointmentStatus)
      ? (query.statut as AppointmentStatus)
      : undefined;
  const redirectTo = withParams(selectedDate, selectedStatus);
  const entries = await getReceptionDay(selectedDate);
  const filtered = selectedStatus
    ? entries.filter((entry) => entry.status === selectedStatus)
    : entries;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <CalendarDays className="text-primary size-5" />
            Rendez-vous
          </h1>
          <p className="text-muted-foreground text-sm">
            Vue globale des rendez-vous de la clinique, tous praticiens confondus.
          </p>
        </div>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <Label htmlFor="date" className="text-xs">
              Date
            </Label>
            <Input id="date" type="date" name="date" defaultValue={selectedDate} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="statut" className="text-xs">
              Statut
            </Label>
            <select
              id="statut"
              name="statut"
              defaultValue={selectedStatus ?? ""}
              className={SELECT_CLASS}
            >
              <option value="">Tous les statuts</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {APPOINTMENT_STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="outline" size="sm">
            Filtrer
          </Button>
        </form>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.rappel ? <FormAlert variant="success" message="Rappel enregistré." /> : null}

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div className="grid gap-1">
            <CardTitle className="text-base capitalize">
              {formatIsoDateLong(selectedDate)}
            </CardTitle>
            <CardDescription>
              {filtered.length} rendez-vous affiché{filtered.length > 1 ? "s" : ""} sur{" "}
              {entries.length}.
              {selectedStatus ? ` Filtre : ${APPOINTMENT_STATUS_LABEL[selectedStatus]}.` : ""}
            </CardDescription>
          </div>
          <div className="flex items-center gap-1">
            <Button asChild variant="outline" size="icon" aria-label="Jour précédent">
              <Link
                href={withParams(addDaysToIsoDate(selectedDate, -1), selectedStatus)}
              >
                <ChevronLeft className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={withParams(today, selectedStatus)}>Aujourd&apos;hui</Link>
            </Button>
            <Button asChild variant="outline" size="icon" aria-label="Jour suivant">
              <Link href={withParams(addDaysToIsoDate(selectedDate, 1), selectedStatus)}>
                <ChevronRight className="size-4" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun rendez-vous à afficher.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Changez de date ou retirez le filtre de statut.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {filtered.map((entry) => (
                <li
                  key={entry.id}
                  className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[auto_1fr_auto]"
                >
                  <span className="bg-muted h-fit w-24 rounded-md py-1 text-center text-sm font-medium tabular-nums">
                    {formatSlotTime(entry.starts_at)} – {formatSlotTime(entry.ends_at)}
                  </span>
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
                      {entry.doctorName ?? "Praticien"}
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
