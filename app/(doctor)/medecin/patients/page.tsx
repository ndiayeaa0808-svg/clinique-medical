import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getCurrentDoctor, getDoctorPatients } from "@/lib/services/doctor";
import { formatDate, initials } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Mes patients",
};

export default async function DoctorPatientsPage() {
  await requireRole("doctor");
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Profil médecin incomplet</CardTitle>
          <CardDescription>Contactez l&apos;administration pour activer votre profil.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const patients = await getDoctorPatients(doctor.id);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Users className="text-primary size-5" />
          Mes patients
        </h1>
        <p className="text-muted-foreground text-sm">
          Patients ayant un rendez-vous ou une consultation avec vous.
        </p>
      </div>

      {patients.length === 0 ? (
        <Card>
          <CardContent className="py-6">
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun patient pour le moment.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Vos patients apparaîtront ici dès leur premier rendez-vous.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-0">
            <ul className="divide-y">
              {patients.map(({ patient, lastVisit, upcoming, consultationCount }) => (
                <li key={patient.id}>
                  <Link
                    href={`/medecin/patients/${patient.id}`}
                    className="hover:bg-accent -mx-2 flex items-center gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                      {initials(patient.first_name, patient.last_name)}
                    </span>
                    <div className="grid flex-1 gap-0.5">
                      <span className="text-sm font-medium">
                        {patient.first_name} {patient.last_name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {patient.patient_number}
                        {patient.phone ? ` · ${patient.phone}` : ""}
                        {lastVisit ? ` · dernier RDV ${formatDate(lastVisit)}` : ""}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {consultationCount} consultation{consultationCount > 1 ? "s" : ""}
                        {upcoming > 0 ? ` · ${upcoming} à venir` : ""}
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

      <div>
        <Button asChild variant="outline" size="sm">
          <Link href="/medecin/agenda">Voir l&apos;agenda</Link>
        </Button>
      </div>
    </div>
  );
}
