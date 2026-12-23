import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ReceiptText, XCircle } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { OfflineForm } from "@/components/shared/offline-form";
import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/session";
import {
  PAYMENT_METHOD_LABEL,
  RECEIPT_STATUS_CLASS,
  RECEIPT_STATUS_LABEL,
} from "@/lib/billing/status";
import { getCashReceipt } from "@/lib/services/cash";
import { getClinicSettings } from "@/lib/services/public";
import { cn } from "@/lib/utils";
import { formatDateTime, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Ticket de caisse",
};

type SearchParams = { annule?: string; erreur?: string; paiement?: string };

export default async function CashReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("payments.view");
  const { id } = await params;
  const query = await searchParams;
  const [detail, clinic] = await Promise.all([getCashReceipt(id), getClinicSettings()]);

  if (!detail) {
    notFound();
  }

  const { receipt, patient, invoice, issuerName } = detail;
  const canCancel = receipt.status === "issued" && session.permissions.includes("receipts.cancel");
  const canPrint = session.permissions.includes("receipts.print");
  const redirectTo = `/reception/caisse/${receipt.id}`;

  return (
    <div className="grid gap-6">
      <div data-print-hide className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception/caisse">
            <ChevronLeft className="size-4" />
            Caisse
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/reception">Accueil &amp; guichet</Link>
          </Button>
          {canPrint ? <PrintButton label="Imprimer (80 mm)" /> : null}
        </div>
      </div>

      {query.paiement ? (
        <div data-print-hide>
          <FormAlert variant="success" message="Paiement encaissé et ticket généré." />
        </div>
      ) : null}
      {query.annule ? (
        <div data-print-hide>
          <FormAlert variant="success" message="Le ticket a été annulé." />
        </div>
      ) : null}
      {query.erreur ? (
        <div data-print-hide>
          <FormAlert variant="error" message={query.erreur} />
        </div>
      ) : null}

      <Card className="print-area thermal-receipt mx-auto w-full max-w-2xl">
        <CardContent className="grid gap-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
            <div className="grid gap-1">
              {clinic.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={clinic.logo_url}
                  alt={clinic.name}
                  className="thermal-logo mb-1 h-12 w-auto object-contain"
                />
              ) : null}
              <p className="text-lg font-semibold">{clinic.name}</p>
              <p className="text-muted-foreground text-xs">
                {[clinic.address, clinic.city].filter(Boolean).join(" · ")}
              </p>
              <p className="text-muted-foreground text-xs">
                {[clinic.phone, clinic.email].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="grid gap-1 text-right">
              <p className="text-muted-foreground flex items-center justify-end gap-1 text-xs uppercase tracking-wide">
                <ReceiptText className="size-3.5" />
                Ticket de caisse
              </p>
              <p className="text-sm font-semibold">{receipt.receipt_number}</p>
              <p className="text-muted-foreground text-xs">{formatDateTime(receipt.issued_at)}</p>
              <span
                className={cn(
                  "ml-auto inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-xs font-medium",
                  RECEIPT_STATUS_CLASS[receipt.status],
                )}
              >
                {RECEIPT_STATUS_LABEL[receipt.status]}
              </span>
            </div>
          </div>

          <div className="grid gap-1 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Patient</span>
              <span className="text-right font-medium">
                {patient ? `${patient.first_name} ${patient.last_name}` : "—"}
                {patient?.patient_number ? (
                  <span className="text-muted-foreground font-normal"> · {patient.patient_number}</span>
                ) : null}
              </span>
            </div>
            {invoice ? (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Facture</span>
                <span className="text-right font-medium">{invoice.invoice_number}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Encaissé par</span>
              <span className="text-right font-medium">{issuerName ?? "—"}</span>
            </div>
          </div>

          <div className="grid gap-2 rounded-lg border p-4 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Montant payé</span>
              <span className="font-semibold">{formatXof(receipt.amount_xof)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Mode de paiement</span>
              <span className="font-medium">{PAYMENT_METHOD_LABEL[receipt.method]}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Reste à payer</span>
              <span className="font-medium">{formatXof(receipt.balance_xof)}</span>
            </div>
            {invoice ? (
              <div className="text-muted-foreground flex justify-between gap-3 border-t pt-2 text-xs">
                <span>Total facture</span>
                <span>{formatXof(invoice.total_xof)}</span>
              </div>
            ) : null}
          </div>

          {receipt.notes ? (
            <p className="text-muted-foreground text-xs">Note : {receipt.notes}</p>
          ) : null}

          {receipt.status === "cancelled" ? (
            <div className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-3 text-xs">
              <p className="font-medium">Ticket annulé</p>
              <p className="mt-0.5">
                {receipt.cancelled_at ? formatDateTime(receipt.cancelled_at) : ""}
                {receipt.cancelled_reason ? ` · ${receipt.cancelled_reason}` : ""}
              </p>
            </div>
          ) : null}

          <p className="text-muted-foreground border-t pt-3 text-center text-[11px]">
            Merci de votre confiance. Ce ticket est un justificatif d&apos;encaissement.
          </p>
        </CardContent>
      </Card>

      {canCancel ? (
        <Card data-print-hide className="mx-auto w-full max-w-2xl border-destructive/30">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center gap-2 text-base">
              <XCircle className="size-4" />
              Annuler ce ticket
            </CardTitle>
            <CardDescription>
              L&apos;annulation est tracée et ne supprime pas l&apos;historique.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OfflineForm
              operation="cancel_cash_receipt"
              label="Annulation du ticket de caisse"
              className="grid gap-3"
            >
              <input type="hidden" name="receiptId" value={receipt.id} />
              <input type="hidden" name="redirectTo" value={redirectTo} />
              <div className="grid gap-1">
                <Label htmlFor="reason" className="text-xs">
                  Motif de l&apos;annulation
                </Label>
                <Textarea
                  id="reason"
                  name="reason"
                  rows={2}
                  maxLength={500}
                  required
                  minLength={3}
                  placeholder="Ex. : erreur de montant, doublon…"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="pin" className="text-xs">
                  Code PIN de sécurité
                </Label>
                <Input
                  id="pin"
                  name="pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  minLength={4}
                  maxLength={6}
                  pattern="\d{4,6}"
                  required
                  className="w-32"
                />
              </div>
              <Button type="submit" variant="destructive" size="sm" className="w-fit">
                Confirmer l&apos;annulation
              </Button>
            </OfflineForm>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
