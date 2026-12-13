import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, Pencil } from "lucide-react";

import { InvoiceEditForm } from "@/components/reception/invoice-edit-form";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getInvoiceDetail } from "@/lib/services/billing";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Modifier la facture",
};

export default async function AdminEditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("invoices.update");
  const { id } = await params;
  const detail = await getInvoiceDetail(id);

  if (!detail) {
    notFound();
  }

  if (detail.invoice.status === "cancelled" || detail.invoice.status === "refunded") {
    redirect(
      `/admin/factures/${id}?erreur=${encodeURIComponent(
        "Cette facture est annulée et ne peut plus être modifiée.",
      )}`,
    );
  }

  const { invoice, items, patient } = detail;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/admin/factures/${invoice.id}`}>
            <ChevronLeft className="size-4" />
            Facture
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Pencil className="text-primary size-5" />
              Modifier {invoice.invoice_number}
            </h1>
            <p className="text-muted-foreground text-sm">
              Émise le {formatDate(invoice.issued_at)}
              {patient ? ` · ${patient.first_name} ${patient.last_name}` : ""}
            </p>
          </div>
          <InvoiceStatusBadge status={invoice.status} />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lignes et remise</CardTitle>
          <CardDescription>
            Toute modification exige le code PIN de sécurité. Les montants, le statut et le solde
            sont recalculés automatiquement. L&apos;opération est tracée dans le journal d&apos;audit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Cette facture ne contient aucune ligne modifiable. Vous pouvez uniquement ajuster la
              remise.
            </p>
          ) : null}
          <InvoiceEditForm invoice={invoice} items={items} basePath="/admin/factures" />
        </CardContent>
      </Card>
    </div>
  );
}
