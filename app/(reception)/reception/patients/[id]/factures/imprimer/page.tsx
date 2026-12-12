import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ReceiptText } from "lucide-react";

import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { INVOICE_STATUS_LABEL } from "@/lib/billing/status";
import { getPatientInvoices } from "@/lib/services/billing";
import { getClinicSettings } from "@/lib/services/public";
import { getReceptionPatient } from "@/lib/services/reception";
import { formatDate, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Factures du patient",
};

export default async function PatientInvoicesPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("invoices.view");
  const { id } = await params;
  const [patient, invoices, clinic] = await Promise.all([
    getReceptionPatient(id),
    getPatientInvoices(id),
    getClinicSettings(),
  ]);

  if (!patient) {
    notFound();
  }

  const billable = invoices.filter(
    (invoice) => invoice.status !== "cancelled" && invoice.status !== "refunded",
  );
  const totalBilled = billable.reduce((sum, invoice) => sum + invoice.total_xof, 0);
  const totalPaid = billable.reduce((sum, invoice) => sum + invoice.amount_paid_xof, 0);
  const totalBalance = billable.reduce((sum, invoice) => sum + invoice.balance_xof, 0);

  return (
    <div className="grid gap-6">
      <style>{`@media print { @page { size: A4; margin: 12mm; } }`}</style>

      <div data-print-hide className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/reception/patients/${patient.id}`}>
            <ChevronLeft className="size-4" />
            Dossier patient
          </Link>
        </Button>
        <PrintButton label="Imprimer toutes les factures" />
      </div>

      <Card className="print-area mx-auto w-full max-w-3xl">
        <CardContent className="grid gap-6 p-6 print:p-0">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
            <div className="grid gap-1">
              <p className="text-lg font-semibold">{clinic.name}</p>
              <p className="text-muted-foreground text-xs">
                {[clinic.address, clinic.city, clinic.country].filter(Boolean).join(" · ")}
              </p>
              <p className="text-muted-foreground text-xs">
                {[clinic.phone, clinic.email].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="grid gap-1 text-right">
              <p className="text-muted-foreground flex items-center justify-end gap-1 text-xs uppercase tracking-wide">
                <ReceiptText className="size-3.5" />
                Relevé des factures
              </p>
              <p className="text-sm font-semibold">
                {patient.first_name} {patient.last_name}
              </p>
              <p className="text-muted-foreground text-xs">
                Dossier {patient.patient_number}
                {patient.phone ? ` · ${patient.phone}` : ""}
              </p>
            </div>
          </header>

          {invoices.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              Aucune facture pour ce patient.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-2 pr-2 font-medium">Facture</th>
                  <th className="py-2 pr-2 font-medium">Date</th>
                  <th className="py-2 pr-2 font-medium">Statut</th>
                  <th className="py-2 pr-2 text-right font-medium">Total</th>
                  <th className="py-2 pr-2 text-right font-medium">Payé</th>
                  <th className="py-2 text-right font-medium">Reste</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-b last:border-0">
                    <td className="py-2 pr-2 font-medium">{invoice.invoice_number}</td>
                    <td className="text-muted-foreground py-2 pr-2">
                      {formatDate(invoice.issued_at)}
                    </td>
                    <td className="py-2 pr-2">{INVOICE_STATUS_LABEL[invoice.status]}</td>
                    <td className="py-2 pr-2 text-right">{formatXof(invoice.total_xof)}</td>
                    <td className="py-2 pr-2 text-right">{formatXof(invoice.amount_paid_xof)}</td>
                    <td className="py-2 text-right font-medium">{formatXof(invoice.balance_xof)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t font-semibold">
                  <td className="py-2" colSpan={3}>
                    Totaux ({billable.length} facture{billable.length > 1 ? "s" : ""} active
                    {billable.length > 1 ? "s" : ""})
                  </td>
                  <td className="py-2 pr-2 text-right">{formatXof(totalBilled)}</td>
                  <td className="py-2 pr-2 text-right">{formatXof(totalPaid)}</td>
                  <td className="py-2 text-right">{formatXof(totalBalance)}</td>
                </tr>
              </tfoot>
            </table>
          )}

          <p className="text-muted-foreground border-t pt-3 text-center text-[11px]">
            Document généré le {formatDate(new Date().toISOString())} · {clinic.name}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
