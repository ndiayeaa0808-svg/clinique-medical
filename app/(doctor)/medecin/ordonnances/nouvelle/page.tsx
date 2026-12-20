import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, Pill } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { DoctorProfileRequired } from "@/components/doctor/doctor-profile-required";
import { SimplePrescriptionForm } from "@/components/medical/simple-prescription-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getCurrentDoctor, getPatientOptions } from "@/lib/services/doctor";
import { getActiveMedicationCatalog } from "@/lib/services/medical-catalog";

export const metadata: Metadata = {
  title: "Nouvelle ordonnance",
};

type SearchParams = { patient?: string; erreur?: string };

export default async function NewPrescriptionPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("prescriptions.create");
  const query = await searchParams;
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <DoctorProfileRequired
        title="Nouvelle ordonnance"
        description="Émettre une ordonnance pour un patient de la clinique."
        icon={Pill}
      />
    );
  }

  const [patients, catalog] = await Promise.all([
    getPatientOptions(),
    getActiveMedicationCatalog(),
  ]);
  const fixedPatient = query.patient
    ? (patients.find((patient) => patient.id === query.patient) ?? null)
    : null;
  const redirectTo = fixedPatient
    ? `/medecin/ordonnances/nouvelle?patient=${fixedPatient.id}`
    : "/medecin/ordonnances/nouvelle";

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/medecin/ordonnances">
            <ChevronLeft className="size-4" />
            Ordonnances
          </Link>
        </Button>
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Pill className="text-primary size-5" />
            Nouvelle ordonnance
          </h1>
          <p className="text-muted-foreground text-sm">
            Choisissez le patient, rédigez l&apos;ordonnance puis émettez-la pour l&apos;imprimer.
          </p>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ordonnance</CardTitle>
          <CardDescription>
            L&apos;ordonnance est émise immédiatement et devient disponible dans le dossier du
            patient et pour l&apos;impression.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SimplePrescriptionForm
            patients={patients}
            fixedPatient={fixedPatient}
            catalog={catalog}
            redirectTo={redirectTo}
          />
        </CardContent>
      </Card>
    </div>
  );
}
