import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Clock,
  Stethoscope,
  Users,
} from "lucide-react";

import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getCurrentDoctor, getDoctorAgenda } from "@/lib/services/doctor";
import { addDaysToIsoDate, formatIsoDateLong, formatSlotTime, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Espace médecin",
};

export default async function DoctorDashboardPage() {
  const { profile } = await requireRole("doctor");
  const doctor = await getCurrentDoctor();

  const greeting = profile.first_name ? `Bonjour Dr ${profile.first_name}` : "Bienvenue";

  if (!doctor) {
    return (
      <div className="grid gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
        <Card>
          <CardContent className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-full">
              <Stethoscope className="size-6" />
            </span>
            <div className="grid max-w-md gap-1">
              <p className="text-base font-semibold">Profil médecin incomplet</p>
              <p className="text-muted-foreground text-sm">
                Votre compte possède le rôle médecin, mais aucune fiche praticien active n&apos;est
                configurée. Contactez l&apos;administration de la clinique pour activer votre accès
                aux patients et aux dossiers.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const today = todayInDakar();
  const tomorrow = addDaysToIsoDate(today, 1);
  const nextWeek = addDaysToIsoDate(today, 7);

  const [todayAppointments, weekAppointments] = await Promise.all([
    getDoctorAgenda(doctor.id, `${today}T00:00:00.000Z`, `${tomorrow}T00:00:00.000Z`),
    getDoctorAgenda(doctor.id, `${today}T00:00:00.000Z`, `${nextWeek}T00:00:00.000Z`),
  ]);

  const activeToday = todayAppointments.filter(
    (entry) => entry.status !== "cancelled" && entry.status !== "no_show",
  );
  const waiting = activeToday.filter((entry) => entry.status === "checked_in").length;
  const inConsultation = activeToday.filter(
    (entry) => entry.status === "in_consultation",
  ).length;
  const completed = activeToday.filter((entry) => entry.status === "completed").length;
  const upcomingWeek = weekAppointments.filter(
    (entry) =>
      entry.status === "pending" ||
      entry.status === "confirmed" ||
      entry.status === "checked_in",
  ).length;

  const stats = [
    { label: "Rendez-vous aujourd'hui", value: activeToday.length, icon: CalendarCheck },
    { label: "En salle d'attente", value: waiting, icon: Users },
    { label: "En consultation", value: inConsultation, icon: Stethoscope },
    { label: "Consultations terminées", value: completed, icon: ClipboardList },
    { label: "À venir cette semaine", value: upcomingWeek, icon: CalendarDays },
  ];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
          <p className="text-muted-foreground text-sm">
            Dr {profile.first_name} {profile.last_name} · {doctor.doctor_number} · Espace collectif
            de la clinique
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/medecin/agenda">
              <CalendarDays className="size-4" />
              Agenda commun
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/medecin/patients">
              <Users className="size-4" />
              Patients de la clinique
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="gap-3 py-4">
              <CardContent className="flex items-center gap-3 px-4">
                <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-md">
                  <Icon className="size-4" />
                </span>
                <div className="grid">
                  <span className="text-2xl leading-none font-semibold">{stat.value}</span>
                  <span className="text-muted-foreground text-xs">{stat.label}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="text-primary size-4" />
            Rendez-vous du jour
          </CardTitle>
          <CardDescription className="capitalize">{formatIsoDateLong(today)}</CardDescription>
        </CardHeader>
        <CardContent>
          {activeToday.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun rendez-vous aujourd&apos;hui.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Consultez l&apos;agenda commun pour préparer les prochains jours.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {activeToday.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <span className="bg-muted w-14 rounded-md py-1 text-center text-sm font-medium tabular-nums">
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
                        {entry.patient?.patient_number
                          ? ` · ${entry.patient.patient_number}`
                          : ""}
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
          )}
        </CardContent>
      </Card>
    </div>
  );
}
