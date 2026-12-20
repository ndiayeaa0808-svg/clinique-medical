import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, FolderOpen } from "lucide-react";

import { DoctorProfileRequired } from "@/components/doctor/doctor-profile-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getCurrentDoctor, getDoctorMedicalDossiers } from "@/lib/services/doctor";
import { formatDate, initials } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Dossiers médicaux",
};

export default async function DoctorDossiersPage() {
  await requirePermission("medical_records.view");
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <DoctorProfileRequired
        title="Dossiers médicaux"
        description="Dossiers médicaux des patients que vous suivez : antécédents, allergies et suivi."
        icon={FolderOpen}
      />
    );
  }

  const dossiers = await getDoctorMedicalDossiers(doctor.id);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <FolderOpen className="text-primary size-5" />
            Dossiers médicaux
          </h1>
          <p className="text-muted-foreground text-sm">
            Dossiers médicaux des patients que vous suivez : antécédents, allergies et suivi.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/medecin/patients">Patients de la clinique</Link>
        </Button>
      </div>

      {dossiers.length === 0 ? (
        <Card>
          <CardContent className="py-6">
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun dossier médical pour le moment.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les dossiers apparaîtront ici dès qu&apos;un patient aura un rendez-vous ou une
                consultation avec vous.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{dossiers.length} dossier(s)</CardTitle>
            <CardDescription>
              Ouvrez un dossier pour modifier les antécédents, les allergies et consulter
              l&apos;historique.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <ul className="divide-y">
              {dossiers.map(({ patient, medicalRecord, lastVisit, consultationCount }) => (
                <li key={patient.id}>
                  <Link
                    href={`/medecin/patients/${patient.id}`}
                    className="hover:bg-accent -mx-2 flex items-center gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                      {initials(patient.first_name, patient.last_name)}
                    </span>
                    <div className="grid min-w-0 flex-1 gap-0.5">
                      <span className="text-sm font-medium">
                        {patient.first_name} {patient.last_name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {patient.patient_number}
                        {lastVisit ? ` · dernier RDV ${formatDate(lastVisit)}` : ""} ·{" "}
                        {consultationCount} consultation{consultationCount > 1 ? "s" : ""}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {medicalRecord?.blood_type
                          ? `Groupe ${medicalRecord.blood_type}`
                          : "Groupe sanguin non renseigné"}
                        {medicalRecord?.chronic_conditions
                          ? ` · ${medicalRecord.chronic_conditions}`
                          : ""}
                      </span>
                    </div>
                    <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
