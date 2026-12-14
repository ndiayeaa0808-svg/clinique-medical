import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, ChevronLeft, UserRound } from "lucide-react";

import { AppointmentExpress } from "@/components/reception/appointment-express";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getActiveServices, getDoctorServiceMap, getPublicDoctors } from "@/lib/services/public";
import { getReceptionPatient } from "@/lib/services/reception";

export const metadata: Metadata = {
  title: "Prendre rendez-vous",
};

export default async function ReceptionBookingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("appointments.create");
  const { id } = await params;
  const patient = await getReceptionPatient(id);

  if (!patient) {
    notFound();
  }

  const [services, doctors, doctorIdsByService] = await Promise.all([
    getActiveServices(),
    getPublicDoctors(),
    getDoctorServiceMap(),
  ]);

  const doctorOptions = doctors.map((doctor) => ({
    id: doctor.id,
    name: `Dr ${doctor.first_name} ${doctor.last_name}`,
  }));

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/reception/patients/${patient.id}`}>
            <ChevronLeft className="size-4" />
            {patient.first_name} {patient.last_name}
          </Link>
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <CalendarPlus className="text-primary size-5" />
          Prendre rendez-vous
        </h1>
        <p className="text-muted-foreground text-sm">
          Choisissez la prestation, la date et le praticien, puis le créneau. Le rendez-vous est
          confirmé immédiatement.
        </p>
      </div>

      <Card>
        <CardContent className="flex items-center gap-3 py-4">
          <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full">
            <UserRound className="size-5" />
          </span>
          <div className="grid gap-0.5">
            <span className="text-sm font-medium">
              {patient.first_name} {patient.last_name}
            </span>
            <span className="text-muted-foreground text-xs">{patient.patient_number}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rendez-vous</CardTitle>
          <CardDescription>
            Prestation, date, praticien et horaire sur un seul écran.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AppointmentExpress
            patientId={patient.id}
            services={services.map((service) => ({
              id: service.id,
              name: service.name,
              price_xof: service.price_xof,
              duration_minutes: service.duration_minutes,
            }))}
            doctors={doctorOptions}
            doctorIdsByService={doctorIdsByService}
            redirectTo={`/reception/patients/${patient.id}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
