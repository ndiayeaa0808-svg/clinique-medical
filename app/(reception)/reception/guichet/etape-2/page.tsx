import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  FileText,
  ReceiptText,
  Stethoscope,
  Ticket,
  UserRound,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getInvoiceDetail } from "@/lib/services/billing";
import { getQueueTicket } from "@/lib/services/queue";
import { getReceptionPatient } from "@/lib/services/reception";
import { formatSlotTime, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Guichet · Étape 2",
};

type SearchParams = { patientId?: string; facture?: string; ticket?: string };

export default async function GuichetStepTwoPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("queue.view");
  const query = await searchParams;

  if (!query.patientId) {
    notFound();
  }

  const [patient, invoiceDetail, ticket] = await Promise.all([
    getReceptionPatient(query.patientId),
    query.facture ? getInvoiceDetail(query.facture) : Promise.resolve(null),
    query.ticket ? getQueueTicket(query.ticket) : Promise.resolve(null),
  ]);

  if (!patient) {
    notFound();
  }

  const invoice = invoiceDetail?.invoice ?? null;
  const serviceLabel =
    invoiceDetail && invoiceDetail.items.length > 0
      ? invoiceDetail.items.map((item) => item.description).join(", ")
      : null;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception">
            <ChevronLeft className="size-4" />
            Guichet
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">Étape 2 · Ticket ou reçu</h1>
        <p className="text-muted-foreground text-sm">
          Le patient est enregistré. Imprimez son ticket d&apos;attente ou son reçu.
        </p>
      </div>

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
              1. Tirer un ticket d&apos;attente
            </CardTitle>
            <CardDescription>Remettez le ticket au patient pour son passage.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {ticket ? (
              <>
                <div className="bg-primary/5 rounded-lg border border-dashed p-4 text-center">
                  <p className="text-muted-foreground text-xs uppercase tracking-wide">
                    Numéro de passage
                  </p>
                  <p className="text-4xl font-semibold tabular-nums">{ticket.ticket_number}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Arrivée {formatSlotTime(ticket.issued_at)}
                  </p>
                </div>
                <Button asChild>
                  <Link href={`/reception/file-attente/${ticket.id}`}>
                    <Ticket className="size-4" />
                    Afficher / imprimer le ticket
                  </Link>
                </Button>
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
              2. Tirer un reçu
            </CardTitle>
            <CardDescription>Reçu de la prestation (facture).</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {invoice ? (
              <>
                <div className="bg-muted/40 rounded-lg border border-dashed p-4 text-center">
                  <p className="text-muted-foreground text-xs uppercase tracking-wide">Montant</p>
                  <p className="text-2xl font-semibold">{formatXof(invoice.total_xof)}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Facture {invoice.invoice_number}
                  </p>
                </div>
                <Button asChild variant="outline">
                  <Link href={`/reception/factures/${invoice.id}/recu`}>
                    <ReceiptText className="size-4" />
                    Afficher / imprimer le reçu
                  </Link>
                </Button>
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
          <Link href={`/reception/patients/${patient.id}`}>Voir les factures du patient</Link>
        </Button>
      </div>
    </div>
  );
}
