import type { Metadata } from "next";
import Link from "next/link";
import { Search, UserPlus, Users } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { searchReceptionPatients } from "@/lib/services/reception";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Patients",
};

type SearchParams = { q?: string; archive?: string; erreur?: string };

export default async function ReceptionPatientsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("patients.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const patients = await searchReceptionPatients(term);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Users className="text-primary size-5" />
            Patients
          </h1>
          <p className="text-muted-foreground text-sm">
            Recherchez un dossier ou créez un nouveau patient.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/reception/patients/nouveau">
            <UserPlus className="size-4" />
            Nouveau patient
          </Link>
        </Button>
      </div>

      {query.archive ? (
        <FormAlert
          variant="success"
          message="Le patient a été retiré des listes actives. Il reste disponible dans les archives."
        />
      ) : null}
      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rechercher</CardTitle>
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
            {term ? `Résultats pour « ${term} »` : "Derniers patients"}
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
                Vérifiez l&apos;orthographe ou créez un nouveau dossier.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {patients.map((patient) => (
                <li key={patient.id}>
                  <Link
                    href={`/reception/patients/${patient.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid gap-0.5">
                      <span className="text-sm font-medium">
                        {patient.first_name} {patient.last_name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {patient.patient_number}
                        {patient.phone ? ` · ${patient.phone}` : ""}
                        {patient.email ? ` · ${patient.email}` : ""}
                      </span>
                    </div>
                    <span className="text-muted-foreground text-xs">
                      Créé le {formatDate(patient.created_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
