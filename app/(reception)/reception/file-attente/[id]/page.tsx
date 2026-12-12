import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Clock, ReceiptText, Ticket } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { QueueStatusBadge } from "@/components/reception/queue-status-badge";
import { CompleteTicketButton } from "@/components/shared/complete-ticket-button";
import { PrintButton } from "@/components/shared/print-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getClinicSettings } from "@/lib/services/public";
import { getQueueTicket } from "@/lib/services/queue";
import { formatIsoDateLong, formatSlotTime } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Ticket d'accueil",
};

type SearchParams = { cree?: string; patientId?: string; facture?: string };

const VISIT_TYPE_LABEL: Record<string, string> = {
  walk_in: "Sans rendez-vous",
  with_appointment: "Avec rendez-vous",
};

export default async function QueueTicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("queue.view");
  const { id } = await params;
  const query = await searchParams;
  const [ticket, clinic] = await Promise.all([getQueueTicket(id), getClinicSettings()]);

  if (!ticket) {
    notFound();
  }

  const canManage = session.permissions.includes("queue.manage");
  const isActive =
    ticket.status === "waiting" ||
    ticket.status === "called" ||
    ticket.status === "in_consultation";

  const contextParams = new URLSearchParams();
  if (query.patientId) {
    contextParams.set("patientId", query.patientId);
  }
  contextParams.set("ticket", ticket.id);
  if (query.facture) {
    contextParams.set("facture", query.facture);
  }
  const contextQuery = contextParams.toString();
  const stepTwoHref = query.patientId
    ? `/reception/guichet/etape-2?${contextQuery}`
    : null;
  const receiptHref = query.facture
    ? `/reception/factures/${query.facture}/recu?${contextQuery}`
    : null;

  return (
    <div className="grid gap-6">
      <div data-print-hide className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception/file-attente">
            <ChevronLeft className="size-4" />
            File d&apos;attente
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {stepTwoHref ? (
            <Button asChild size="sm" variant="ghost">
              <Link href={stepTwoHref}>Étape 2 (guichet)</Link>
            </Button>
          ) : null}
          {receiptHref ? (
            <Button asChild size="sm" variant="outline">
              <Link href={receiptHref}>
                <ReceiptText className="size-4" />
                Reçu de paiement
              </Link>
            </Button>
          ) : null}
          {canManage && isActive ? (
            <CompleteTicketButton
              ticketId={ticket.id}
              redirectTo={`/reception/file-attente/${ticket.id}?${contextQuery}`}
            />
          ) : null}
          <PrintButton label="Imprimer le ticket (80 mm)" />
        </div>
      </div>

      {query.cree ? (
        <div data-print-hide>
          <FormAlert
            variant="success"
            message={`Ticket ${ticket.ticket_number} généré. Remettez-le au patient.`}
          />
        </div>
      ) : null}

      <Card className="print-area thermal-receipt mx-auto w-full max-w-sm">
        <CardContent className="grid gap-4 py-6 text-center">
          <div className="grid gap-1">
            {clinic.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clinic.logo_url}
                alt={clinic.name}
                className="thermal-logo mx-auto mb-1 h-12 w-auto object-contain"
              />
            ) : null}
            <p className="text-sm font-semibold">{clinic.name}</p>
            <p className="text-muted-foreground text-xs">
              {[clinic.address, clinic.city].filter(Boolean).join(" · ")}
            </p>
            {clinic.phone ? (
              <p className="text-muted-foreground text-xs">Tél. {clinic.phone}</p>
            ) : null}
          </div>

          <div className="grid gap-1 border-y border-dashed py-4">
            <p className="text-muted-foreground flex items-center justify-center gap-1 text-xs uppercase tracking-wide">
              <Ticket className="size-3.5" />
              Ticket d&apos;accueil
            </p>
            <p className="thermal-number text-5xl font-bold tracking-tight tabular-nums">
              {ticket.ticket_number}
            </p>
            <div className="flex items-center justify-center gap-2 text-xs">
              <QueueStatusBadge status={ticket.status} />
            </div>
          </div>

          <div className="grid gap-2 text-left text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Patient</span>
              <span className="text-right font-medium">
                {ticket.patient
                  ? `${ticket.patient.first_name} ${ticket.patient.last_name}`
                  : "—"}
              </span>
            </div>
            {ticket.patient?.patient_number ? (
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Dossier</span>
                <span className="text-right font-medium">{ticket.patient.patient_number}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Praticien</span>
              <span className="text-right font-medium">{ticket.doctorName ?? "Non précisé"}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Service</span>
              <span className="text-right font-medium">{ticket.serviceName ?? "Non précisé"}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Type de visite</span>
              <span className="text-right font-medium">
                {VISIT_TYPE_LABEL[ticket.visit_type] ?? ticket.visit_type}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Arrivée</span>
              <span className="text-right font-medium">
                {formatSlotTime(ticket.issued_at)}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Date</span>
              <span className="text-right font-medium capitalize">
                {formatIsoDateLong(ticket.ticket_date)}
              </span>
            </div>
            {ticket.notes ? (
              <div className="border-t pt-2 text-xs">
                <span className="text-muted-foreground">Notes : </span>
                {ticket.notes}
              </div>
            ) : null}
          </div>

          <p className="text-muted-foreground flex items-center justify-center gap-1 border-t border-dashed pt-3 text-[11px]">
            <Clock className="size-3" />
            Veuillez patienter, votre numéro sera appelé.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
