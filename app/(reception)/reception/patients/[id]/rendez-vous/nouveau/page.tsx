import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronLeft, Clock, Stethoscope, UserRound } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { staffBookAppointmentFormAction } from "@/lib/actions/reception";
import { requirePermission } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import {
  getActiveServices,
  getDoctorIdsForService,
  getPublicDoctors,
} from "@/lib/services/public";
import { getReceptionPatient } from "@/lib/services/reception";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import {
  addDaysToIsoDate,
  formatIsoDateLong,
  formatIsoDateShort,
  formatSlotTime,
  formatXof,
  initials,
  isValidIsoDate,
  todayInDakar,
} from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Prendre rendez-vous",
};

type SearchParams = {
  service?: string;
  doctor?: string;
  date?: string;
  erreur?: string;
};

export default async function ReceptionBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("appointments.create");
  const { id } = await params;
  const query = await searchParams;
  const patient = await getReceptionPatient(id);

  if (!patient) {
    notFound();
  }

  const BASE_PATH = `/reception/patients/${patient.id}/rendez-vous/nouveau`;
  const [services, doctors] = await Promise.all([getActiveServices(), getPublicDoctors()]);

  const selectedService = query.service
    ? services.find((service) => service.slug === query.service)
    : undefined;

  let serviceDoctors: typeof doctors = [];
  if (selectedService) {
    const doctorIds = await getDoctorIdsForService(selectedService.id);
    serviceDoctors = doctors.filter((doctor) => doctorIds.includes(doctor.id));
  }

  const selectedDoctor = query.doctor
    ? serviceDoctors.find((doctor) => doctor.id === query.doctor)
    : undefined;

  const today = todayInDakar();
  const selectedDate =
    query.date && isValidIsoDate(query.date) ? query.date : addDaysToIsoDate(today, 1);

  let slots: string[] = [];
  let slotsError: string | null = null;

  if (selectedService && selectedDoctor) {
    if (!isSupabaseConfigured()) {
      slotsError = "La réservation n'est pas configurée.";
    } else {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc("get_available_slots", {
        p_doctor_id: selectedDoctor.id,
        p_service_id: selectedService.id,
        p_date: selectedDate,
      });

      if (error) {
        slotsError = "Impossible de charger les créneaux pour le moment.";
      } else {
        slots = data ?? [];
      }
    }
  }

  const buildHref = (overrides: {
    service?: string | null;
    doctor?: string | null;
    date?: string | null;
  }) => {
    const search = new URLSearchParams();
    const service =
      overrides.service === undefined ? selectedService?.slug : overrides.service;
    const doctor = overrides.doctor === undefined ? selectedDoctor?.id : overrides.doctor;
    const date = overrides.date === undefined ? selectedDate : overrides.date;

    if (service) search.set("service", service);
    if (doctor) search.set("doctor", doctor);
    if (date) search.set("date", date);

    const searchString = search.toString();
    return searchString ? `${BASE_PATH}?${searchString}` : BASE_PATH;
  };

  const days = Array.from({ length: 10 }, (_, index) => addDaysToIsoDate(today, index));

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/reception/patients/${patient.id}`}>
            <ChevronLeft className="size-4" />
            {patient.first_name} {patient.last_name}
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">Prendre rendez-vous</h1>
        <p className="text-muted-foreground text-sm">
          Le rendez-vous est confirmé immédiatement au nom du patient.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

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

      {!selectedService ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">1. Choisir une prestation</CardTitle>
          </CardHeader>
          <CardContent>
            {services.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {services.map((service) => (
                  <Link
                    key={service.id}
                    href={buildHref({ service: service.slug, doctor: null })}
                    className="hover:bg-accent flex items-start justify-between gap-3 rounded-lg border p-4 transition-colors"
                  >
                    <div className="grid gap-1">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <Stethoscope className="text-primary size-4" />
                        {service.name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {service.duration_minutes} min · {formatXof(service.price_xof)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">Aucune prestation disponible.</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {selectedService && !selectedDoctor ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">2. Choisir un praticien</CardTitle>
            <CardDescription>
              {selectedService.name} · {selectedService.duration_minutes} min ·{" "}
              {formatXof(selectedService.price_xof)}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {serviceDoctors.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {serviceDoctors.map((doctor) => (
                  <Link
                    key={doctor.id}
                    href={buildHref({ doctor: doctor.id })}
                    className="hover:bg-accent flex items-center gap-3 rounded-lg border p-4 transition-colors"
                  >
                    <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                      {initials(doctor.first_name, doctor.last_name)}
                    </span>
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">
                        Dr {doctor.first_name} {doctor.last_name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {doctor.specialty_name ?? "Médecine générale"}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                Aucun praticien ne propose cette prestation actuellement.
              </p>
            )}
            <div>
              <Button asChild variant="outline" size="sm">
                <Link href={buildHref({ service: null, doctor: null })}>
                  Changer de prestation
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {selectedService && selectedDoctor ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="text-primary size-4" />
              3. Date et créneau
            </CardTitle>
            <CardDescription>
              Dr {selectedDoctor.first_name} {selectedDoctor.last_name} · {selectedService.name}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {days.map((day) => (
                <Link
                  key={day}
                  href={buildHref({ date: day })}
                  className={cn(
                    "shrink-0 rounded-md border px-3 py-2 text-center text-xs font-medium transition-colors",
                    day === selectedDate
                      ? "bg-primary text-primary-foreground border-primary"
                      : "hover:bg-accent",
                  )}
                >
                  {formatIsoDateShort(day)}
                </Link>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <CalendarDays className="text-muted-foreground size-4" />
              <p className="text-sm font-medium capitalize">{formatIsoDateLong(selectedDate)}</p>
            </div>

            {slotsError ? <FormAlert variant="error" message={slotsError} /> : null}

            {!slotsError && slots.length === 0 ? (
              <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                <p className="text-sm font-medium">Aucun créneau disponible ce jour.</p>
                <p className="text-muted-foreground mt-1 text-xs">Choisissez une autre date.</p>
              </div>
            ) : null}

            {slots.length > 0 ? (
              <form action={staffBookAppointmentFormAction} className="grid gap-4">
                <input type="hidden" name="patientId" value={patient.id} />
                <input type="hidden" name="serviceId" value={selectedService.id} />
                <input type="hidden" name="doctorId" value={selectedDoctor.id} />
                <input
                  type="hidden"
                  name="redirectTo"
                  value={`/reception/patients/${patient.id}`}
                />

                <fieldset className="grid gap-2">
                  <legend className="text-sm font-medium">Créneaux disponibles</legend>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {slots.map((slot) => (
                      <label key={slot} className="cursor-pointer">
                        <input
                          type="radio"
                          name="startsAt"
                          value={slot}
                          required
                          className="peer sr-only"
                        />
                        <span className="border-input hover:bg-accent peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:border-primary peer-focus-visible:ring-ring/50 flex h-10 items-center justify-center rounded-md border text-sm font-medium transition-colors peer-focus-visible:ring-[3px]">
                          {formatSlotTime(slot)}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="grid gap-2">
                  <Label htmlFor="reason">Motif (optionnel)</Label>
                  <Textarea id="reason" name="reason" rows={2} maxLength={500} />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit">
                    <Clock className="size-4" />
                    Confirmer le rendez-vous
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link href={buildHref({ doctor: null })}>Changer de praticien</Link>
                  </Button>
                </div>
              </form>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
