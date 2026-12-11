import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Search, UserPlus, UserRound } from "lucide-react";

import { PatientQuickForm } from "@/components/reception/patient-quick-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { searchReceptionPatients } from "@/lib/services/reception";

export const metadata: Metadata = {
  title: "Guichet express",
};

type SearchParams = { q?: string };

export default async function GuichetPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("patients.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const canCreatePatient = session.permissions.includes("patients.create");
  const patients = await searchReceptionPatients(term);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception">
            <ChevronLeft className="size-4" />
            Guichet
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">Guichet express</h1>
        <p className="text-muted-foreground text-sm">
          Trouvez un patient pour encaisser, prendre un rendez-vous ou imprimer un ticket.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="text-primary size-4" />
            Rechercher un patient
          </CardTitle>
          <CardDescription>Nom, téléphone, email ou numéro de dossier.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-wrap gap-2">
            <Input
              name="q"
              defaultValue={term}
              placeholder="Ex. : Diallo, 77 000 00 00, PAT-2026-000123"
              aria-label="Rechercher un patient"
              className="min-w-0 flex-1"
              autoFocus
            />
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              Rechercher
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {term ? `Résultats pour « ${term} »` : "Patients récents"}
            </CardTitle>
            <CardDescription>
              {patients.length} dossier{patients.length > 1 ? "s" : ""}. Cliquez pour agir.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {patients.length === 0 ? (
              <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                <p className="text-sm font-medium">Aucun patient trouvé.</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Enregistrez un nouveau dossier à droite.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {patients.map((patient) => (
                  <li key={patient.id}>
                    <Link
                      href={`/reception/guichet/${patient.id}`}
                      className="hover:bg-accent -mx-2 flex items-center gap-3 rounded-md px-2 py-3 transition-colors"
                    >
                      <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full">
                        <UserRound className="size-4" />
                      </span>
                      <div className="grid min-w-0 gap-0.5">
                        <span className="truncate text-sm font-medium">
                          {patient.first_name} {patient.last_name}
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          {patient.patient_number}
                          {patient.phone ? ` · ${patient.phone}` : ""}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="text-primary size-4" />
              Nouveau patient
            </CardTitle>
            <CardDescription>
              Création rapide. Les doublons sont détectés automatiquement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canCreatePatient ? (
              <PatientQuickForm />
            ) : (
              <p className="text-muted-foreground text-sm">
                Vous n&apos;avez pas la permission d&apos;enregistrer un patient.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
