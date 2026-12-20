import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, FlaskConical } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { DoctorProfileRequired } from "@/components/doctor/doctor-profile-required";
import { SimpleLabRequestForm } from "@/components/medical/simple-lab-request-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getCurrentDoctor, getPatientOptions } from "@/lib/services/doctor";
import { getActiveLabExamCatalog } from "@/lib/services/medical-catalog";

export const metadata: Metadata = {
  title: "Nouvelle analyse",
};

type SearchParams = { patient?: string; erreur?: string };

export default async function NewLabRequestPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("lab_requests.create");
  const query = await searchParams;
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <DoctorProfileRequired
        title="Nouvelle analyse"
        description="Demander des analyses pour un patient de la clinique."
        icon={FlaskConical}
      />
    );
  }

  const [patients, catalog] = await Promise.all([
    getPatientOptions(),
    getActiveLabExamCatalog(),
  ]);
  const fixedPatient = query.patient
    ? (patients.find((patient) => patient.id === query.patient) ?? null)
    : null;
  const redirectTo = fixedPatient
    ? `/medecin/analyses/nouvelle?patient=${fixedPatient.id}`
    : "/medecin/analyses/nouvelle";

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/medecin/analyses">
            <ChevronLeft className="size-4" />
            Analyses
          </Link>
        </Button>
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <FlaskConical className="text-primary size-5" />
            Nouvelle analyse
          </h1>
          <p className="text-muted-foreground text-sm">
            Choisissez le patient, cochez les analyses puis créez la demande à imprimer.
          </p>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Demande d&apos;analyses</CardTitle>
          <CardDescription>
            La demande est transmise immédiatement au secrétariat et au laboratoire.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SimpleLabRequestForm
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
