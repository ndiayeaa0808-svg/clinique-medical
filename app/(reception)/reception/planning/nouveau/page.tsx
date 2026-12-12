import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, ChevronLeft, Search, UserPlus, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { searchReceptionPatients } from "@/lib/services/reception";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Nouveau rendez-vous",
};

type SearchParams = { q?: string };

export default async function NewAppointmentPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("appointments.create");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const patients = await searchReceptionPatients(term);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception/planning">
            <ChevronLeft className="size-4" />
            Rendez-vous
          </Link>
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <CalendarPlus className="text-primary size-5" />
          Nouveau rendez-vous
        </h1>
        <p className="text-muted-foreground text-sm">
          Sélectionnez le patient, puis choisissez la prestation, le praticien et le créneau.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Rechercher le patient</CardTitle>
          <CardDescription>Nom, téléphone, email ou numéro de dossier.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="grid flex-1 gap-1">
              <Input
                name="q"
                defaultValue={term}
                placeholder="Ex. : Diallo, 77 000 00 00, PAT-2026-000123"
                aria-label="Rechercher un patient"
                autoFocus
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
            2. Choisissez le patient à qui attribuer le rendez-vous.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {patients.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun patient trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Enregistrez d&apos;abord le patient au guichet.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link href="/reception">
                  <UserPlus className="size-4" />
                  Enregistrer un patient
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
                  <div className="flex items-center gap-3">
                    <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full">
                      <UserRound className="size-4" />
                    </span>
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">
                        {patient.first_name} {patient.last_name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {patient.patient_number}
                        {patient.phone ? ` · ${patient.phone}` : ""}
                        {patient.created_at ? ` · créé le ${formatDate(patient.created_at)}` : ""}
                      </span>
                    </div>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/reception/patients/${patient.id}/rendez-vous/nouveau`}>
                      <CalendarPlus className="size-4" />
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
