import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import type { AgendaEntry } from "@/lib/services/doctor";
import { getCurrentDoctor, getDoctorAgenda } from "@/lib/services/doctor";
import {
  addDaysToIsoDate,
  formatIsoDateLong,
  formatSlotTime,
  todayInDakar,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Rendez-vous",
};

const UPCOMING_DAYS = 30;

export default async function DoctorAppointmentsPage() {
  await requirePermission("appointments.view");
  const doctor = await getCurrentDoctor();
  const today = todayInDakar();
  const endDate = addDaysToIsoDate(today, UPCOMING_DAYS);

  const entries = await getDoctorAgenda(
    doctor?.id ?? "",
    `${today}T00:00:00.000Z`,
    `${endDate}T00:00:00.000Z`,
  );

  const activeEntries = entries.filter(
    (entry) => entry.status !== "cancelled" && entry.status !== "no_show",
  );
  const groups = new Map<string, AgendaEntry[]>();
  for (const entry of activeEntries) {
    const key = entry.starts_at.slice(0, 10);
    const list = groups.get(key);
    if (list) {
      list.push(entry);
    } else {
      groups.set(key, [entry]);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Rendez-vous de la clinique</h1>
        <p className="text-muted-foreground text-sm">
          Tous les rendez-vous des {UPCOMING_DAYS} prochains jours, avec le médecin prévu et la
          prise en charge en cours.
        </p>
      </div>

      {groups.size === 0 ? (
        <Card>
          <CardContent className="py-6">
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun rendez-vous à venir.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les nouveaux rendez-vous planifiés apparaîtront ici.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        [...groups.entries()].map(([date, dayEntries]) => (
          <Card key={date}>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div className="grid gap-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarDays className="text-primary size-4" />
                  <span className="capitalize">{formatIsoDateLong(date)}</span>
                </CardTitle>
                <CardDescription>
                  {dayEntries.length} rendez-vous planifié{dayEntries.length > 1 ? "s" : ""}.
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/medecin/agenda?date=${date}`}>Voir l&apos;agenda</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {dayEntries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3">
                      <span className="bg-muted w-16 rounded-md py-1 text-center text-sm font-medium tabular-nums">
                        {formatSlotTime(entry.starts_at)}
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
                          {entry.reason ? ` · ${entry.reason}` : ""}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {entry.responsibleDoctorName
                            ? `Pris en charge par ${entry.responsibleDoctorName}`
                            : `Prévu avec ${entry.doctorName ?? "un médecin"} · En attente`}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <AppointmentStatusBadge status={entry.status} />
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/medecin/rendez-vous/${entry.id}`}>Ouvrir</Link>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
