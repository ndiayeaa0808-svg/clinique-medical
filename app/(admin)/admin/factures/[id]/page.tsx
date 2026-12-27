import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, ChevronLeft, Pencil, ReceiptText } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { ConfirmSubmitButton } from "@/components/shared/confirm-submit-button";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/billing/status";
import { getInvoiceDetail } from "@/lib/services/billing";
import { formatDate, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Facture",
};

type SearchParams = { annulee?: string; erreur?: string };

export default async function AdminInvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("invoices.view");
  const { id } = await params;
  const query = await searchParams;
  const detail = await getInvoiceDetail(id);

  if (!detail) {
    notFound();
  }

  const { invoice, items, payments, patient, doctorName } = detail;
  const isOpen = invoice.status !== "cancelled" && invoice.status !== "refunded";
  const canEdit = isOpen && session.permissions.includes("invoices.update");
  const canCancel = isOpen && session.permissions.includes("invoices.cancel");

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/factures">
            <ChevronLeft className="size-4" />
            Factures
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <ReceiptText className="text-primary size-5" />
              {invoice.invoice_number}
            </h1>
            <p className="text-muted-foreground text-sm">
              Émise le {formatDate(invoice.issued_at)}
              {patient
                ? ` · ${patient.first_name} ${patient.last_name}${
                    patient.patient_number ? ` (${patient.patient_number})` : ""
                  }`
                : ""}
              {doctorName ? ` · ${doctorName}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/admin/factures/${invoice.id}/modifier`}>
                  <Pencil className="size-4" />
                  Modifier
                </Link>
              </Button>
            ) : null}
            <InvoiceStatusBadge status={invoice.status} />
          </div>
        </div>
      </div>
      {query.annulee ? <FormAlert variant="success" message="La facture a été annulée." /> : null}
      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Détail</CardTitle>
            <CardDescription>Prestations facturées.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ul className="divide-y">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-2 first:pt-0"
                >
                  <div className="grid gap-0.5">
                    <span className="text-sm font-medium">{item.description}</span>
                    <span className="text-muted-foreground text-xs">
                      {item.quantity} × {formatXof(item.unit_price_xof)}
                    </span>
                  </div>
                  <span className="text-sm font-medium">{formatXof(item.line_total_xof)}</span>
                </li>
              ))}
            </ul>

            <dl className="grid gap-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Sous-total</dt>
                <dd>{formatXof(invoice.subtotal_xof)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Remise</dt>
                <dd>-{formatXof(invoice.discount_xof)}</dd>
              </div>
              <div className="flex justify-between font-medium">
                <dt>Total</dt>
                <dd>{formatXof(invoice.total_xof)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Payé</dt>
                <dd>{formatXof(invoice.amount_paid_xof)}</dd>
              </div>
              <div className="flex justify-between text-base font-semibold">
                <dt>Solde</dt>
                <dd>{formatXof(invoice.balance_xof)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Paiements</CardTitle>
              <CardDescription>
                Consultation seule : l&apos;encaissement se fait à la réception.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {payments.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucun paiement enregistré.</p>
              ) : (
                <ul className="divide-y">
                  {payments.map((payment) => (
                    <li
                      key={payment.id}
                      className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="grid gap-0.5">
                        <span className="text-sm font-medium">
                          {formatXof(payment.amount_xof)} · {PAYMENT_METHOD_LABEL[payment.method]}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {formatDate(payment.paid_at)}
                          {payment.reference ? ` · ${payment.reference}` : ""}
                        </span>
                      </div>
                      <span className="text-muted-foreground text-xs">
                        {PAYMENT_STATUS_LABEL[payment.status]}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {canCancel ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Ban className="text-destructive size-4" />
                  Annuler la facture
                </CardTitle>
                <CardDescription>
                  Un code PIN est requis. Si des paiements ont été encaissés, ils seront remboursés
                  et les reçus annulés. La facture reste visible dans l&apos;historique.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OfflineForm operation="cancel_invoice" className="grid gap-3">
                  <input type="hidden" name="invoiceId" value={invoice.id} />
                  <input type="hidden" name="redirectTo" value={`/admin/factures/${invoice.id}`} />
                  <div className="grid gap-2">
                    <Label htmlFor="reason">Motif (optionnel)</Label>
                    <Input id="reason" name="reason" maxLength={300} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="pin">Code PIN de sécurité</Label>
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
                    />
                  </div>
                  <ConfirmSubmitButton
                    message="Annuler définitivement cette facture ?"
                    variant="destructive"
                    size="sm"
                    className="w-fit"
                  >
                    Annuler la facture
                  </ConfirmSubmitButton>
                </OfflineForm>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
