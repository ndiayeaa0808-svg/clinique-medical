import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ReceiptText } from "lucide-react";

import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { INVOICE_STATUS_LABEL } from "@/lib/billing/status";
import { getInvoiceDetail } from "@/lib/services/billing";
import { getClinicSettings } from "@/lib/services/public";
import { formatDateTime, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Reçu de facture",
};

export default async function InvoiceReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("invoices.view");
  const { id } = await params;
  const [detail, clinic] = await Promise.all([getInvoiceDetail(id), getClinicSettings()]);

  if (!detail) {
    notFound();
  }

  const { invoice, items, patient, doctorName } = detail;

  return (
    <div className="grid gap-6">
      <div data-print-hide className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={`/reception/factures/${invoice.id}`}>
            <ChevronLeft className="size-4" />
            Facture
          </Link>
        </Button>
        <PrintButton label="Imprimer le reçu (80 mm)" />
      </div>

      <Card className="print-area thermal-receipt mx-auto w-full max-w-sm">
        <CardContent className="grid gap-4 py-6 text-sm">
          <div className="grid gap-1 text-center">
            {clinic.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clinic.logo_url}
                alt={clinic.name}
                className="thermal-logo mx-auto mb-1 h-12 w-auto object-contain"
              />
            ) : null}
            <p className="font-semibold">{clinic.name}</p>
            <p className="text-muted-foreground text-xs">
              {[clinic.address, clinic.city].filter(Boolean).join(" · ")}
            </p>
            {clinic.phone ? (
              <p className="text-muted-foreground text-xs">Tél. {clinic.phone}</p>
            ) : null}
          </div>

          <div className="grid gap-1 border-y border-dashed py-3 text-center">
            <p className="text-muted-foreground flex items-center justify-center gap-1 text-xs uppercase tracking-wide">
              <ReceiptText className="size-3.5" />
              Reçu / Facture
            </p>
            <p className="font-semibold">{invoice.invoice_number}</p>
            <p className="text-muted-foreground text-xs">{formatDateTime(invoice.issued_at)}</p>
          </div>

          <div className="grid gap-1">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Patient</span>
              <span className="text-right font-medium">
                {patient ? `${patient.first_name} ${patient.last_name}` : "—"}
              </span>
            </div>
            {patient?.patient_number ? (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Dossier</span>
                <span className="text-right font-medium">{patient.patient_number}</span>
              </div>
            ) : null}
            {doctorName ? (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Praticien</span>
                <span className="text-right font-medium">{doctorName}</span>
              </div>
            ) : null}
          </div>

          <ul className="grid gap-1 border-y border-dashed py-3">
            {items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3">
                <span className="min-w-0">
                  {item.description}
                  <span className="text-muted-foreground"> × {item.quantity}</span>
                </span>
                <span className="shrink-0 font-medium">{formatXof(item.line_total_xof)}</span>
              </li>
            ))}
          </ul>

          <dl className="grid gap-1">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Sous-total</dt>
              <dd>{formatXof(invoice.subtotal_xof)}</dd>
            </div>
            {invoice.discount_xof > 0 ? (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Remise</dt>
                <dd>-{formatXof(invoice.discount_xof)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between font-semibold">
              <dt>Total</dt>
              <dd>{formatXof(invoice.total_xof)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Payé</dt>
              <dd>{formatXof(invoice.amount_paid_xof)}</dd>
            </div>
            <div className="flex justify-between font-semibold">
              <dt>Reste à payer</dt>
              <dd>{formatXof(invoice.balance_xof)}</dd>
            </div>
            <div className="text-muted-foreground flex justify-between text-xs">
              <dt>Statut</dt>
              <dd>{INVOICE_STATUS_LABEL[invoice.status]}</dd>
            </div>
          </dl>

          <p className="text-muted-foreground border-t border-dashed pt-3 text-center text-[11px]">
            Merci de votre confiance. Ce reçu est un justificatif de prestation.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
