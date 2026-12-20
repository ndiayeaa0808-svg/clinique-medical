import type { Metadata } from "next";
import Link from "next/link";
import { Pill, Plus } from "lucide-react";

import { DoctorProfileRequired } from "@/components/doctor/doctor-profile-required";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import {
  PRESCRIPTION_STATUS_CLASS,
  PRESCRIPTION_STATUS_LABEL,
} from "@/lib/consultations/status";
import { getCurrentDoctor, getDoctorPrescriptions } from "@/lib/services/doctor";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Ordonnances",
};

export default async function DoctorPrescriptionsPage() {
  const session = await requirePermission("prescriptions.view");
  const doctor = await getCurrentDoctor();

  if (!doctor) {
    return (
      <DoctorProfileRequired
        title="Ordonnances"
        description="Ordonnances récentes de la clinique, consultables et imprimables."
        icon={Pill}
      />
    );
  }

  const prescriptions = await getDoctorPrescriptions(doctor.id);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Pill className="text-primary size-5" />
            Ordonnances
          </h1>
          <p className="text-muted-foreground text-sm">
            Ordonnances récentes de la clinique, consultables et imprimables.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {session.permissions.includes("prescriptions.create") ? (
            <Button asChild size="sm">
              <Link href="/medecin/ordonnances/nouvelle">
                <Plus className="size-4" />
                Nouvelle ordonnance
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href="/medecin/consultations">Consultations</Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mes ordonnances</CardTitle>
          <CardDescription>
            {prescriptions.length} ordonnance{prescriptions.length > 1 ? "s" : ""} sur les 100
            dernières.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {prescriptions.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune ordonnance pour le moment.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Utilisez « Nouvelle ordonnance » pour émettre une ordonnance pour un patient.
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
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {prescription.prescription_number}
                      <span
                        className={cn(
                          "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          PRESCRIPTION_STATUS_CLASS[prescription.status],
                        )}
                      >
                        {PRESCRIPTION_STATUS_LABEL[prescription.status]}
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {prescription.patient
                        ? `${prescription.patient.first_name} ${prescription.patient.last_name}`
                        : "Patient"}{" "}
                      · {formatDate(prescription.issued_at)}
                    </span>
                    {prescription.items.length > 0 ? (
                      <span className="text-muted-foreground truncate text-xs">
                        {prescription.items.map((item) => item.medication_name).join(", ")}
                      </span>
                    ) : null}
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/medecin/ordonnances/${prescription.id}`}>
                      {prescription.status === "draft"
                        ? "Reprendre"
                        : prescription.status === "issued"
                          ? "Voir / imprimer"
                          : "Consulter"}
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
