import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, ChevronRight, ReceiptText, Users } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getActiveHospitalizations } from "@/lib/services/hospitalization";
import { formatDateTime, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Hospitalisations en cours",
};

type SearchParams = { erreur?: string };

export default async function ReceptionHospitalizationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("medical_records.view");
  const query = await searchParams;
  const stays = await getActiveHospitalizations();

  const totalBalance = stays.reduce((sum, stay) => sum + (stay.invoice?.balance_xof ?? 0), 0);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <BedDouble className="text-primary size-5" />
            Hospitalisations en cours
          </h1>
          <p className="text-muted-foreground text-sm">
            Patients actuellement hospitalisés, factures provisoires et soldes à encaisser. Les
            actes et la sortie se gèrent depuis le dossier du patient.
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

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Séjours en cours</p>
            <p className="text-2xl font-semibold">{stays.length}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Restant à encaisser</p>
            <p className="text-2xl font-semibold">{formatXof(totalBalance)}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Patients</p>
            <p className="text-2xl font-semibold">
              {new Set(stays.map((stay) => stay.hospitalization.patient_id)).size}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Liste des séjours</CardTitle>
          <CardDescription>
            Du plus ancien au plus récent. Cliquez sur un patient pour ajouter des actes ou
            enregistrer sa sortie.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {stays.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune hospitalisation en cours.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Ouvrez le dossier d&apos;un patient pour l&apos;admettre en hospitalisation.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {stays.map(({ hospitalization, patient, invoice }) => (
                <li
                  key={hospitalization.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid min-w-0 gap-1">
                    <span className="text-sm font-medium">
                      {patient
                        ? `${patient.first_name} ${patient.last_name}`
                        : "Patient introuvable"}
                      {patient ? (
                        <span className="text-muted-foreground ml-2 text-xs font-normal">
                          {patient.patient_number}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      Admis le {formatDateTime(hospitalization.admitted_at)}
                      {hospitalization.ward ? ` · ${hospitalization.ward}` : ""} · Motif :{" "}
                      {hospitalization.reason}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      Tarif journalier : {formatXof(hospitalization.daily_rate_xof)}
                      {invoice
                        ? ` · Facture ${invoice.invoice_number} · Total ${formatXof(invoice.total_xof)} · Reste ${formatXof(invoice.balance_xof)}`
                        : ""}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {invoice ? <InvoiceStatusBadge status={invoice.status} /> : null}
                    {invoice ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/reception/factures/${invoice.id}`}>
                          <ReceiptText className="size-4" />
                          Facture
                        </Link>
                      </Button>
                    ) : null}
                    <Button asChild size="sm">
                      <Link href={`/reception/patients/${hospitalization.patient_id}`}>
                        Dossier &amp; soins
                        <ChevronRight className="size-4" />
                      </Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
