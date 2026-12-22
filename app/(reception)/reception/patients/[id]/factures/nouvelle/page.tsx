import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ReceiptText } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { InvoiceCreateForm } from "@/components/reception/invoice-create-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getActiveServices } from "@/lib/services/public";
import { getReceptionPatient } from "@/lib/services/reception";

export const metadata: Metadata = {
  title: "Nouvelle facture",
};

type SearchParams = { erreur?: string };

export default async function NewInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("invoices.create");
  const { id } = await params;
  const query = await searchParams;
  const patient = await getReceptionPatient(id);

  if (!patient) {
    notFound();
  }

  const services = await getActiveServices();

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/reception/patients/${patient.id}`}>
            <ChevronLeft className="size-4" />
            {patient.first_name} {patient.last_name}
          </Link>
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ReceiptText className="text-primary size-5" />
          Nouvelle facture
        </h1>
        <p className="text-muted-foreground text-sm">
          Patient : {patient.first_name} {patient.last_name} · {patient.patient_number}
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Prestations</CardTitle>
          <CardDescription>
            Ajoutez autant de prestations que nécessaire et ajustez le prix unitaire si besoin. Le
            total est calculé automatiquement (quantité × tarif − remise).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucune prestation active. Contactez l&apos;administrateur.
            </p>
          ) : (
            <InvoiceCreateForm
              patientId={patient.id}
              services={services.map((service) => ({
                id: service.id,
                name: service.name,
                price_xof: service.price_xof,
              }))}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
