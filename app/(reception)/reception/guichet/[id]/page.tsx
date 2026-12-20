import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarPlus,
  ChevronLeft,
  CreditCard,
  FileText,
  Phone,
  TicketPlus,
  UserRound,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { AppointmentExpress } from "@/components/reception/appointment-express";
import { QuickPayForm } from "@/components/reception/quick-pay-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { issueQueueTicketFormAction } from "@/lib/actions/queue";
import { requirePermission } from "@/lib/auth/session";
import {
  getActiveServices,
  getDoctorServiceMap,
  getPublicDoctors,
} from "@/lib/services/public";
import { getReceptionPatient } from "@/lib/services/reception";

export const metadata: Metadata = {
  title: "Guichet patient",
};

type SearchParams = {
  cree?: string;
  rdv?: string;
  erreur?: string;
  doublon?: string;
};

export default async function GuichetPatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("patients.view");
  const { id } = await params;
  const query = await searchParams;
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

  const canPay = session.permissions.includes("payments.create");
  const canTicket = session.permissions.includes("queue.ticket.create");

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception">
            <ChevronLeft className="size-4" />
            Accueil &amp; guichet
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-full">
              <UserRound className="size-5" />
            </span>
            <div className="grid gap-0.5">
              <h1 className="text-2xl font-semibold tracking-tight">
                {patient.first_name} {patient.last_name}
              </h1>
              <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span>Dossier {patient.patient_number}</span>
                {patient.phone ? (
                  <span className="flex items-center gap-1">
                    <Phone className="size-3.5" />
                    {patient.phone}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href={`/reception/patients/${patient.id}`}>
              <FileText className="size-4" />
              Dossier complet
            </Link>
          </Button>
        </div>
      </div>

      {query.cree ? <FormAlert variant="success" message="Le dossier patient a été créé." /> : null}
      {query.rdv ? <FormAlert variant="success" message="Le rendez-vous a été enregistré." /> : null}
      {query.doublon ? (
        <FormAlert variant="error" message="Ce patient existe déjà. Aucun doublon n'a été créé." />
      ) : null}
      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {canPay ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard className="text-primary size-4" />
                Encaissement express
              </CardTitle>
              <CardDescription>
                Facture + paiement + ticket thermique en une seule action.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <QuickPayForm
                patientId={patient.id}
                services={services.map((service) => ({
                  id: service.id,
                  name: service.name,
                  price_xof: service.price_xof,
                }))}
              />
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarPlus className="text-primary size-4" />
              Rendez-vous express
            </CardTitle>
            <CardDescription>
              Prestation, praticien et créneau sur un seul écran.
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
            />
          </CardContent>
        </Card>

        {canTicket ? (
          <Card id="ticket">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TicketPlus className="text-primary size-4" />
                Ticket d&apos;accueil
              </CardTitle>
              <CardDescription>
                Attribue un numéro de passage et imprime le ticket thermique. Le praticien et la
                prestation sont optionnels.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={issueQueueTicketFormAction} className="grid gap-3">
                <input type="hidden" name="patientId" value={patient.id} />
                <input type="hidden" name="redirectTo" value={`/reception/guichet/${patient.id}`} />

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1">
                    <Label htmlFor="ticket-visitType">Type de visite</Label>
                    <select
                      id="ticket-visitType"
                      name="visitType"
                      defaultValue="walk_in"
                      className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                    >
                      <option value="walk_in">Sans rendez-vous</option>
                      <option value="with_appointment">Avec rendez-vous</option>
                    </select>
                  </div>

                  <div className="grid gap-1">
                    <Label htmlFor="ticket-doctorId">Praticien</Label>
                    <select
                      id="ticket-doctorId"
                      name="doctorId"
                      defaultValue=""
                      className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                    >
                      <option value="">Non précisé</option>
                      {doctors.map((doctor) => (
                        <option key={doctor.id} value={doctor.id}>
                          Dr {doctor.first_name} {doctor.last_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-1">
                  <Label htmlFor="ticket-serviceId">Prestation / service</Label>
                  <select
                    id="ticket-serviceId"
                    name="serviceId"
                    defaultValue=""
                    className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                  >
                    <option value="">Non précisé</option>
                    {services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-1">
                  <Label htmlFor="ticket-notes">Notes (optionnel)</Label>
                  <Textarea
                    id="ticket-notes"
                    name="notes"
                    rows={2}
                    maxLength={500}
                    placeholder="Ex. : vient pour un contrôle, urgence…"
                  />
                </div>

                <SubmitButton pendingLabel="Génération…" className="w-fit">
                  <TicketPlus className="size-4" />
                  Générer le ticket
                </SubmitButton>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
