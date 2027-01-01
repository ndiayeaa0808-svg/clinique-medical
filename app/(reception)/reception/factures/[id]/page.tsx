import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, ChevronLeft, CreditCard, Pencil, ReceiptText } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { OfflineReceiptForm } from "@/components/reception/offline-receipt-form";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/shared/confirm-submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/billing/status";
import { getInvoiceDetail } from "@/lib/services/billing";
import { getClinicSettings } from "@/lib/services/public";
import { formatDate, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Facture",
};

type SearchParams = {
  cree?: string;
  paiement?: string;
  annulee?: string;
  modifie?: string;
  erreur?: string;
};

const PAYMENT_METHODS = ["cash", "wave", "orange_money", "other"] as const;

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("invoices.view");
  const { id } = await params;
  const query = await searchParams;
  const [detail, clinic] = await Promise.all([getInvoiceDetail(id), getClinicSettings()]);

  if (!detail) {
    notFound();
  }

  const { invoice, items, payments, patient, doctorName } = detail;
  const isOpen = invoice.status !== "cancelled" && invoice.status !== "refunded";
  const canPay = invoice.balance_xof > 0 && isOpen;
  const canEdit = isOpen && session.permissions.includes("invoices.update");
  const canCancel = isOpen && session.permissions.includes("invoices.cancel");

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception/factures">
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
              {patient ? (
                <>
                  {" · "}
                  <Link
                    href={`/reception/patients/${patient.id}`}
                    className="underline underline-offset-2"
                  >
                    {patient.first_name} {patient.last_name}
                  </Link>
                </>
              ) : null}
              {doctorName ? ` · ${doctorName}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/reception/factures/${invoice.id}/modifier`}>
                  <Pencil className="size-4" />
                  Modifier
                </Link>
              </Button>
            ) : null}
            <Button asChild size="sm" variant="outline">
              <Link href={`/reception/factures/${invoice.id}/recu`}>
                <ReceiptText className="size-4" />
                Imprimer le reçu
              </Link>
            </Button>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
        </div>
      </div>

      {query.cree ? <FormAlert variant="success" message="La facture a été créée." /> : null}
      {query.modifie ? <FormAlert variant="success" message="La facture a été modifiée." /> : null}
      {query.paiement ? (
        <FormAlert variant="success" message="Le paiement a été enregistré." />
      ) : null}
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
          {canPay ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CreditCard className="text-primary size-4" />
                  Encaisser
                </CardTitle>
                <CardDescription>Solde restant : {formatXof(invoice.balance_xof)}.</CardDescription>
              </CardHeader>
              <CardContent>
                <OfflineReceiptForm
                  operation="record_payment"
                  label="Encaissement de la facture"
                  className="grid gap-4"
                  receipt={{
                    patientName: patient ? `${patient.first_name} ${patient.last_name}` : "Patient",
                    patientNumber: patient?.patient_number ?? null,
                    invoiceNumber: invoice.invoice_number,
                    doctorName,
                    clinicName: clinic.name,
                    logoUrl: clinic.logo_url,
                    items: items.map((item) => ({
                      label: item.description,
                      quantity: item.quantity,
                      amountXof: item.line_total_xof,
                    })),
                    totalXof: invoice.total_xof,
                    balanceBeforeXof: invoice.balance_xof,
                    amountXof: invoice.balance_xof,
                    method: "cash",
                  }}
                >
                  <input type="hidden" name="invoiceId" value={invoice.id} />
                  <div className="grid gap-2">
                    <Label htmlFor="amountXof">Montant (XOF)</Label>
                    <Input
                      id="amountXof"
                      name="amountXof"
                      type="number"
                      min={1}
                      max={invoice.balance_xof}
                      step={1}
                      defaultValue={invoice.balance_xof}
                      required
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="method">Moyen de paiement</Label>
                    <select
                      id="method"
                      name="method"
                      defaultValue="cash"
                      className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {PAYMENT_METHOD_LABEL[method]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="reference">Référence (optionnel)</Label>
                    <Input id="reference" name="reference" maxLength={120} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="notes">Note (optionnel)</Label>
                    <Textarea id="notes" name="notes" rows={2} maxLength={500} />
                  </div>
                  <Button type="submit">Enregistrer le paiement</Button>
                </OfflineReceiptForm>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="text-muted-foreground py-6 text-sm">
                {invoice.balance_xof <= 0
                  ? "Cette facture est soldée."
                  : "Cette facture ne peut plus recevoir de paiement."}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Paiements</CardTitle>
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
                  et les reçus annulés.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OfflineForm
                  operation="cancel_invoice"
                  label="Annulation de la facture"
                  className="grid gap-3"
                >
                  <input type="hidden" name="invoiceId" value={invoice.id} />
                  <input
                    type="hidden"
                    name="redirectTo"
                    value={`/reception/factures/${invoice.id}`}
                  />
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
                    message="Annuler définitivement cette facture ? Les paiements encaissés seront remboursés et les reçus annulés."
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
