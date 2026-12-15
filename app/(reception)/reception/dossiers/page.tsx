import type { Metadata } from "next";
import Link from "next/link";
import { FolderOpen, Pill, Printer, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { PRESCRIPTION_STATUS_LABEL } from "@/lib/consultations/status";
import { getClinicPrescriptions } from "@/lib/services/doctor";
import { searchReceptionPatients } from "@/lib/services/reception";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Dossiers et ordonnances",
};

type SearchParams = { q?: string };

export default async function ReceptionDossiersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("medical_records.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const canViewPatients = session.permissions.includes("patients.view");
  const canPrintPrescriptions = session.permissions.includes("prescriptions.print");
  const canViewPrescriptions = session.permissions.includes("prescriptions.view");

  const [patients, prescriptions] = await Promise.all([
    searchReceptionPatients(term),
    canViewPrescriptions ? getClinicPrescriptions(30) : Promise.resolve([]),
  ]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <FolderOpen className="text-primary size-5" />
          Dossiers et ordonnances
        </h1>
        <p className="text-muted-foreground text-sm">
          Retrouvez un dossier patient et imprimez les ordonnances récentes.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rechercher un dossier</CardTitle>
          <CardDescription>Nom, téléphone, email ou numéro de dossier.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="grid min-w-56 flex-1 gap-1">
              <Input
                name="q"
                defaultValue={term}
                placeholder="Ex. : Diallo, 77 000 00 00, PAT-2026-000123"
                aria-label="Rechercher un dossier patient"
              />
            </div>
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              Rechercher
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {term ? `Dossiers pour « ${term} »` : "Dossiers patients récents"}
            </CardTitle>
            <CardDescription>
              {patients.length} dossier{patients.length > 1 ? "s" : ""}. Ouvrez la fiche pour
              consulter l&apos;historique complet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {patients.length === 0 ? (
              <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                <p className="text-sm font-medium">Aucun dossier trouvé.</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Vérifiez l&apos;orthographe ou essayez un autre numéro de dossier.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {patients.map((patient) => {
                  const content = (
                    <>
                      <div className="grid min-w-0 gap-0.5">
                        <span className="truncate text-sm font-medium">
                          {patient.first_name} {patient.last_name}
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          {patient.patient_number}
                          {patient.phone ? ` · ${patient.phone}` : ""}
                        </span>
                      </div>
                      <span className="text-muted-foreground shrink-0 text-xs">
                        Créé le {formatDate(patient.created_at)}
                      </span>
                    </>
                  );

                  return (
                    <li key={patient.id}>
                      {canViewPatients ? (
                        <Link
                          href={`/reception/patients/${patient.id}`}
                          className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-3 transition-colors"
                        >
                          {content}
                        </Link>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                          {content}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {canViewPrescriptions ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Pill className="text-primary size-4" />
                Ordonnances récentes
              </CardTitle>
              <CardDescription>
                {prescriptions.length} ordonnance{prescriptions.length > 1 ? "s" : ""} sur les 30
                dernières.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {prescriptions.length === 0 ? (
                <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                  <p className="text-sm font-medium">Aucune ordonnance enregistrée.</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Les ordonnances émises en consultation apparaîtront ici.
                  </p>
                </div>
              ) : (
                <ul className="divide-y">
                  {prescriptions.map((prescription) => (
                    <li
                      key={prescription.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="grid min-w-0 gap-0.5">
                        <span className="text-sm font-medium">
                          {prescription.prescription_number}
                          <span className="text-muted-foreground ml-2 text-xs font-normal">
                            {PRESCRIPTION_STATUS_LABEL[prescription.status]}
                          </span>
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          {prescription.patient
                            ? `${prescription.patient.first_name} ${prescription.patient.last_name}`
                            : "Patient"}{" "}
                          · {prescription.doctorName ?? "Médecin"} ·{" "}
                          {formatDate(prescription.issued_at)}
                        </span>
                        {prescription.items.length > 0 ? (
                          <span className="text-muted-foreground truncate text-xs">
                            {prescription.items.map((item) => item.medication_name).join(", ")}
                          </span>
                        ) : null}
                      </div>
                      {canPrintPrescriptions ? (
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/reception/ordonnances/${prescription.id}`}>
                            <Printer className="size-4" />
                            Imprimer
                          </Link>
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
