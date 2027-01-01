import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  FileText,
  ReceiptText,
  Stethoscope,
  Ticket,
  UserRound,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { OfflineReceiptForm } from "@/components/reception/offline-receipt-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getInvoiceDetail } from "@/lib/services/billing";
import { getClinicSettings } from "@/lib/services/public";
import { getQueueTicket } from "@/lib/services/queue";
import { getReceptionPatient } from "@/lib/services/reception";
import { formatSlotTime, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Guichet · Étape 2",
};

type SearchParams = {
  patientId?: string;
  facture?: string;
  ticket?: string;
  paiement?: string;
  erreur?: string;
};

const PAYMENT_METHODS = ["cash", "wave", "orange_money", "other"] as const;

export default async function GuichetStepTwoPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("queue.view");
  const query = await searchParams;

  if (!query.patientId) {
    notFound();
  }

  const [patient, invoiceDetail, ticket, clinic] = await Promise.all([
    getReceptionPatient(query.patientId),
    query.facture ? getInvoiceDetail(query.facture) : Promise.resolve(null),
    query.ticket ? getQueueTicket(query.ticket) : Promise.resolve(null),
    getClinicSettings(),
  ]);

  if (!patient) {
    notFound();
  }

  const invoice = invoiceDetail?.invoice ?? null;
  const serviceLabel =
    invoiceDetail && invoiceDetail.items.length > 0
      ? invoiceDetail.items.map((item) => item.description).join(", ")
      : null;

  const canRecordPayment = session.permissions.includes("payments.create");
  const isOpen =
    invoice !== null && invoice.status !== "cancelled" && invoice.status !== "refunded";
  const canPay = Boolean(invoice && isOpen && invoice.balance_xof > 0);

  const contextParams = new URLSearchParams();
  contextParams.set("patientId", patient.id);
  if (invoice) {
    contextParams.set("facture", invoice.id);
  }
  if (ticket) {
    contextParams.set("ticket", ticket.id);
  }
  const contextQuery = contextParams.toString();
  const stepTwoHref = `/reception/guichet/etape-2?${contextQuery}`;
  const ticketHref = ticket ? `/reception/file-attente/${ticket.id}?${contextQuery}` : null;
  const receiptHref = invoice ? `/reception/factures/${invoice.id}/recu?${contextQuery}` : null;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception">
            <ChevronLeft className="size-4" />
            Guichet
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">Étape 2 · Ticket et reçu</h1>
        <p className="text-muted-foreground text-sm">
          Le patient est enregistré. Imprimez son ticket d&apos;attente, encaissez le règlement puis
          imprimez son reçu — dans l&apos;ordre que vous voulez.
        </p>
      </div>

      {query.paiement ? (
        <FormAlert variant="success" message="Paiement enregistré. La facture est à jour." />
      ) : null}
      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      <FormAlert
        variant="success"
        message={`Patient enregistré : ${
          ticket ? `ticket ${ticket.ticket_number} attribué` : "dossier créé"
        }.`}
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex items-center gap-3">
            <span className="bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-full">
              <UserRound className="size-5" />
            </span>
            <div className="grid gap-0.5">
              <span className="text-sm font-medium">
                {patient.first_name} {patient.last_name}
              </span>
              <span className="text-muted-foreground flex flex-wrap items-center gap-x-3 text-xs">
                <span>{patient.patient_number}</span>
                {serviceLabel ? (
                  <span className="flex items-center gap-1">
                    <Stethoscope className="size-3" />
                    {serviceLabel}
                  </span>
                ) : null}
                {ticket?.doctorName ? <span>{ticket.doctorName}</span> : null}
              </span>
            </div>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href={`/reception/patients/${patient.id}`}>
              <FileText className="size-4" />
              Dossier complet
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Ticket className="text-primary size-4" />
              1. Ticket d&apos;attente
            </CardTitle>
            <CardDescription>Remettez le ticket au patient pour son passage.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {ticket ? (
              <>
                <div className="bg-primary/5 rounded-lg border border-dashed p-4 text-center">
                  <p className="text-muted-foreground text-xs tracking-wide uppercase">
                    Numéro de passage
                  </p>
                  <p className="text-4xl font-semibold tabular-nums">{ticket.ticket_number}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Arrivée {formatSlotTime(ticket.issued_at)}
                  </p>
                </div>
                {ticketHref ? (
                  <Button asChild>
                    <Link href={ticketHref}>
                      <Ticket className="size-4" />
                      Afficher / imprimer le ticket
                    </Link>
                  </Button>
                ) : null}
              </>
            ) : (
              <p className="text-muted-foreground text-sm">Aucun ticket généré.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ReceiptText className="text-primary size-4" />
              2. Reçu de paiement
            </CardTitle>
            <CardDescription>Facture de la prestation à encaisser et à remettre.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {invoice ? (
              <>
                <div className="bg-muted/40 grid gap-1 rounded-lg border border-dashed p-4 text-center">
                  <p className="text-muted-foreground text-xs tracking-wide uppercase">
                    Montant total
                  </p>
                  <p className="text-2xl font-semibold">{formatXof(invoice.total_xof)}</p>
                  <p className="text-muted-foreground text-xs">
                    Facture {invoice.invoice_number} · Payé {formatXof(invoice.amount_paid_xof)}
                  </p>
                  <p className="text-sm font-medium">
                    Reste à payer : {formatXof(invoice.balance_xof)}
                  </p>
                  <div className="mt-1 flex justify-center">
                    <InvoiceStatusBadge status={invoice.status} />
                  </div>
                </div>

                {canPay && canRecordPayment ? (
                  <OfflineReceiptForm
                    operation="record_payment"
                    label="Encaissement au guichet"
                    className="grid gap-3"
                    receipt={{
                      patientName: `${patient.first_name} ${patient.last_name}`,
                      patientNumber: patient.patient_number,
                      invoiceNumber: invoice.invoice_number,
                      doctorName: invoiceDetail?.doctorName ?? null,
                      clinicName: clinic.name,
                      logoUrl: clinic.logo_url,
                      items: (invoiceDetail?.items ?? []).map((item) => ({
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
                    <input type="hidden" name="redirectTo" value={stepTwoHref} />
                    <div className="grid grid-cols-2 gap-2">
                      <div className="grid gap-1">
                        <Label htmlFor="amountXof" className="text-xs">
                          Montant (XOF)
                        </Label>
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
                      <div className="grid gap-1">
                        <Label htmlFor="method" className="text-xs">
                          Moyen de paiement
                        </Label>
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
                    </div>
                    <Button type="submit" size="sm">
                      <CreditCard className="size-4" />
                      Encaisser et valider le paiement
                    </Button>
                  </OfflineReceiptForm>
                ) : null}

                {invoice.balance_xof <= 0 ? (
                  <p className="flex items-center justify-center gap-1 text-sm font-medium text-green-700">
                    <CheckCircle2 className="size-4" />
                    Facture soldée
                  </p>
                ) : null}

                {receiptHref ? (
                  <Button asChild variant="outline">
                    <Link href={receiptHref}>
                      <ReceiptText className="size-4" />
                      Afficher / imprimer le reçu
                    </Link>
                  </Button>
                ) : null}
              </>
            ) : (
              <p className="text-muted-foreground text-sm">Aucune facture générée.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/reception">
            <CheckCircle2 className="size-4" />
            Nouvel arrivant
          </Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href={stepTwoHref}>Rafraîchir cette page</Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href={`/reception/patients/${patient.id}`}>Voir les factures du patient</Link>
        </Button>
      </div>
    </div>
  );
}
