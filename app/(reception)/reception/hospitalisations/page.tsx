import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, ReceiptText, Users } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { HospitalizationsWorkspace } from "@/components/reception/hospitalizations-workspace";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import { getHospitalizationWorkspace } from "@/lib/services/hospitalization";

export const metadata: Metadata = {
  title: "Hospitalisations",
};

type SearchParams = { erreur?: string; sejour?: string };

const SUCCESS_MESSAGE: Record<string, string> = {
  synchronise: "Le séjour a été enregistré sur le serveur.",
  annule: "Le séjour et sa facture provisoire ont été annulés.",
};

export default async function ReceptionHospitalizationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("medical_records.view");
  const query = await searchParams;
  const canManage =
    session.permissions.includes("medical_records.update") ||
    session.permissions.includes("invoices.create");
  const canCancel = session.permissions.includes("invoices.cancel");
  const data = await getHospitalizationWorkspace({ canManage, canCancel });
  const successMessage = query.sejour ? SUCCESS_MESSAGE[query.sejour] : undefined;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <BedDouble className="text-primary size-5" />
            Hospitalisations
          </h1>
          <p className="text-muted-foreground text-sm">
            Admissions, actes de soins et sorties des patients hospitalisés. Le poste de travail
            fonctionne en ligne et hors connexion, puis se synchronise automatiquement.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/reception/factures">
              <ReceiptText className="size-4" />
              Factures &amp; paiements
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/reception/patients">
              <Users className="size-4" />
              Patients
            </Link>
          </Button>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {successMessage ? <FormAlert variant="success" message={successMessage} /> : null}

      <HospitalizationsWorkspace initialData={data} />
    </div>
  );
}
