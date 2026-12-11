import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ReceiptText } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createInvoiceFormAction } from "@/lib/actions/billing";
import { requirePermission } from "@/lib/auth/session";
import { getActiveServices } from "@/lib/services/public";
import { getReceptionPatient } from "@/lib/services/reception";
import { formatXof } from "@/lib/utils/format";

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
          <CardTitle className="text-base">Prestation</CardTitle>
          <CardDescription>
            Le total est calculé automatiquement (quantité × tarif − remise).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucune prestation active. Contactez l&apos;administrateur.
            </p>
          ) : (
            <form action={createInvoiceFormAction} className="grid gap-4">
              <input type="hidden" name="patientId" value={patient.id} />
              <div className="grid gap-2">
                <Label htmlFor="serviceId">Prestation *</Label>
                <select
                  id="serviceId"
                  name="serviceId"
                  required
                  defaultValue=""
                  className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                >
                  <option value="" disabled>
                    Choisir une prestation
                  </option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name} — {formatXof(service.price_xof)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="grid gap-2">
                  <Label htmlFor="quantity">Quantité</Label>
                  <Input
                    id="quantity"
                    name="quantity"
                    type="number"
                    min={1}
                    max={50}
                    step={1}
                    defaultValue={1}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="discountXof">Remise (XOF)</Label>
                  <Input
                    id="discountXof"
                    name="discountXof"
                    type="number"
                    min={0}
                    step={1}
                    defaultValue={0}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="dueDays">Échéance</Label>
                  <select
                    id="dueDays"
                    name="dueDays"
                    defaultValue="0"
                    className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                  >
                    <option value="0">Immédiate</option>
                    <option value="7">7 jours</option>
                    <option value="15">15 jours</option>
                    <option value="30">30 jours</option>
                  </select>
                </div>
              </div>
              <div>
                <Button type="submit">Créer la facture</Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
