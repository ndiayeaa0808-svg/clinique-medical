import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Search, Stethoscope, TicketPlus, UserRound } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { issueQueueTicketFormAction } from "@/lib/actions/queue";
import { requirePermission } from "@/lib/auth/session";
import { getActiveServices, getPublicDoctors } from "@/lib/services/public";
import { getReceptionPatient, searchReceptionPatients } from "@/lib/services/reception";
import { formatDate, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Générer un ticket d'accueil",
};

type SearchParams = { q?: string; patientId?: string; erreur?: string };

export default async function NewQueueTicketPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("queue.ticket.create");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";

  const patient = query.patientId ? await getReceptionPatient(query.patientId) : null;
  if (query.patientId && !patient) {
    notFound();
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception/file-attente">
            <ChevronLeft className="size-4" />
            File d&apos;attente
          </Link>
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <TicketPlus className="text-primary size-5" />
          Générer un ticket d&apos;accueil
        </h1>
        <p className="text-muted-foreground text-sm">
          Un numéro de passage quotidien est attribué automatiquement.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      {patient ? (
        <TicketForm
          patient={{
            id: patient.id,
            firstName: patient.first_name,
            lastName: patient.last_name,
            patientNumber: patient.patient_number,
            birthDate: patient.date_of_birth,
          }}
        />
      ) : (
        <PatientPicker term={term} />
      )}
    </div>
  );
}

async function TicketForm({
  patient,
}: {
  patient: {
    id: string;
    firstName: string;
    lastName: string;
    patientNumber: string;
    birthDate: string | null;
  };
}) {
  const [services, doctors] = await Promise.all([getActiveServices(), getPublicDoctors()]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Patient</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-3">
          <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full">
            <UserRound className="size-5" />
          </span>
          <div className="grid gap-0.5">
            <span className="text-sm font-medium">
              {patient.firstName} {patient.lastName}
            </span>
            <span className="text-muted-foreground text-xs">
              {patient.patientNumber}
              {patient.birthDate ? ` · Né(e) le ${formatDate(patient.birthDate)}` : ""}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Détails du passage</CardTitle>
          <CardDescription>Le praticien et la prestation sont optionnels.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={issueQueueTicketFormAction} className="grid gap-4">
            <input type="hidden" name="patientId" value={patient.id} />

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-1">
                <Label htmlFor="visitType">Type de visite</Label>
                <select
                  id="visitType"
                  name="visitType"
                  defaultValue="walk_in"
                  className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                >
                  <option value="walk_in">Sans rendez-vous</option>
                  <option value="with_appointment">Avec rendez-vous</option>
                </select>
              </div>

              <div className="grid gap-1">
                <Label htmlFor="doctorId">Praticien</Label>
                <select
                  id="doctorId"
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
              <Label htmlFor="serviceId">Prestation / service</Label>
              <select
                id="serviceId"
                name="serviceId"
                defaultValue=""
                className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
              >
                <option value="">Non précisé</option>
                {services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} · {formatXof(service.price_xof)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1">
              <Label htmlFor="notes">Notes (optionnel)</Label>
              <Textarea
                id="notes"
                name="notes"
                rows={2}
                maxLength={500}
                placeholder="Ex. : vient pour un contrôle, urgence…"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit">
                <TicketPlus className="size-4" />
                Générer le ticket
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href="/reception/file-attente/nouveau">Changer de patient</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

async function PatientPicker({ term }: { term: string }) {
  const patients = await searchReceptionPatients(term);

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rechercher le patient</CardTitle>
          <CardDescription>Nom, téléphone, email ou numéro de dossier.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="grid flex-1 gap-1">
              <input
                name="q"
                defaultValue={term}
                placeholder="Ex. : Diallo, 77 000 00 00, PAT-2026-000123"
                aria-label="Rechercher un patient"
                className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
              />
            </div>
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              Rechercher
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {term ? `Résultats pour « ${term} »` : "Patients récents"}
          </CardTitle>
          <CardDescription>
            {patients.length} dossier{patients.length > 1 ? "s" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {patients.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun patient trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Créez d&apos;abord le dossier depuis la page Patients.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link href="/reception/patients/nouveau">
                  <Stethoscope className="size-4" />
                  Nouveau patient
                </Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y">
              {patients.map((patient) => (
                <li
                  key={patient.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid gap-0.5">
                    <span className="text-sm font-medium">
                      {patient.first_name} {patient.last_name}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {patient.patient_number}
                      {patient.phone ? ` · ${patient.phone}` : ""}
                    </span>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/reception/file-attente/nouveau?patientId=${patient.id}`}>
                      Choisir
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
