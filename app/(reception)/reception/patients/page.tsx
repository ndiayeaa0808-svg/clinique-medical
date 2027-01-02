import type { Metadata } from "next";
import Link from "next/link";
import { Search, UserPlus, Users } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import {
  PatientsResults,
  type ReceptionPatientListItem,
} from "@/components/reception/patients-results";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { searchReceptionPatients } from "@/lib/services/reception";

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
  const patientItems: ReceptionPatientListItem[] = patients.map((patient) => ({
    id: patient.id,
    first_name: patient.first_name,
    last_name: patient.last_name,
    patient_number: patient.patient_number,
    phone: patient.phone,
    email: patient.email,
    created_at: patient.created_at,
  }));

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

      <PatientsResults patients={patientItems} term={term} />
    </div>
  );
}
