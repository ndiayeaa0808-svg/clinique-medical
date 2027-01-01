"use client";

import { useEffect } from "react";
import { AlertTriangle, CheckCircle2, Clock, Printer, RefreshCw, Ticket, WifiOff, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  getOfflineTicketStatus,
  type OfflineTicket,
  type OfflineTicketSyncStatus,
} from "@/lib/offline/tickets";
import { formatIsoDateLong, formatSlotTime } from "@/lib/utils/format";

const VISIT_TYPE_LABEL: Record<string, string> = {
  walk_in: "Sans rendez-vous",
  with_appointment: "Avec rendez-vous",
};

const STATUS_COPY: Record<
  OfflineTicketSyncStatus,
  { title: string; description: string; printLabel: string; iconClass: string }
> = {
  pending: {
    title: "Ticket provisoire généré hors ligne",
    description:
      "Enregistré localement sur cet appareil, en attente de synchronisation. Le ticket définitif sera créé automatiquement dès le retour de la connexion.",
    printLabel: "Hors ligne · provisoire",
    iconClass: "bg-amber-500/10 text-amber-600",
  },
  syncing: {
    title: "Synchronisation en cours…",
    description:
      "Le ticket provisoire est en cours de transmission au serveur. Il reste consultable et imprimable en attendant la confirmation.",
    printLabel: "Synchronisation en cours…",
    iconClass: "bg-sky-500/10 text-sky-600",
  },
  synced: {
    title: "Ticket synchronisé avec succès",
    description:
      "La création du ticket a été confirmée par le serveur. Le ticket définitif prend désormais le relais dans la liste d'attente.",
    printLabel: "Synchronisé avec succès",
    iconClass: "bg-emerald-500/10 text-emerald-600",
  },
  failed: {
    title: "Échec de synchronisation",
    description:
      "Le ticket local n'a pas pu être confirmé par le serveur. Il est conservé pour consultation ; vérifiez le message puis réessayez la synchronisation.",
    printLabel: "Échec de synchronisation",
    iconClass: "bg-rose-500/10 text-rose-600",
  },
};

function StatusIcon({ status }: { status: OfflineTicketSyncStatus }) {
  if (status === "syncing") {
    return <RefreshCw className="size-4 animate-spin" aria-hidden="true" />;
  }
  if (status === "synced") {
    return <CheckCircle2 className="size-4" aria-hidden="true" />;
  }
  if (status === "failed") {
    return <AlertTriangle className="size-4" aria-hidden="true" />;
  }
  return <WifiOff className="size-4" aria-hidden="true" />;
}

export function OfflineTicketDialog({
  ticket,
  syncState,
  error,
  onClose,
  onNext,
  nextLabel,
}: {
  ticket: OfflineTicket;
  syncState?: OfflineTicketSyncStatus;
  error?: string | null;
  onClose: () => void;
  onNext?: () => void;
  nextLabel?: string;
}) {
  const effectiveStatus = syncState ?? getOfflineTicketStatus(ticket);
  const copy = STATUS_COPY[effectiveStatus];
  const errorMessage = error ?? ticket.lastError ?? null;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.offlineTicketPrint = "1";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      delete root.dataset.offlineTicketPrint;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Ticket provisoire ${ticket.number}`}
      data-offline-ticket-overlay
      className="fixed inset-0 z-[120] overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:p-8"
    >
      <div className="mx-auto grid w-full max-w-md gap-4">
        <Card data-print-hide>
          <CardContent className="grid gap-3 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-full ${copy.iconClass}`}
                >
                  <StatusIcon status={effectiveStatus} />
                </span>
                <div className="grid gap-0.5">
                  <p className="text-sm font-semibold">{copy.title}</p>
                  <p className="text-muted-foreground text-xs">{copy.description}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Fermer"
                title="Fermer"
                onClick={onClose}
              >
                <X className="size-4" />
              </Button>
            </div>
            {effectiveStatus === "failed" && errorMessage ? (
              <p
                role="alert"
                className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-700"
              >
                {errorMessage}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => window.print()}>
                <Printer className="size-4" />
                Imprimer le ticket (80 mm)
              </Button>
              {onNext ? (
                <Button type="button" variant="outline" size="sm" onClick={onNext}>
                  {nextLabel ?? "Suivant"}
                </Button>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={onClose}>
                  Fermer
                </Button>
              )}
            </div>
            {onNext ? (
              <p className="text-muted-foreground text-xs">
                Le reçu de paiement provisoire s&apos;affichera juste après.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card
          data-offline-ticket-print-area
          className="print-area thermal-receipt mx-auto w-full max-w-sm"
        >
          <CardContent className="grid gap-4 py-6 text-center print:p-0">
            <div className="grid gap-1">
              {ticket.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={ticket.logoUrl}
                  alt={ticket.clinicName || "Logo de la clinique"}
                  className="thermal-logo mx-auto mb-1 h-12 w-auto object-contain"
                />
              ) : null}
              <p className="text-sm font-semibold">{ticket.clinicName || "Clinique Médicale"}</p>
            </div>

            <div className="grid gap-1 border-y border-dashed py-4">
              <p className="text-muted-foreground flex items-center justify-center gap-1 text-xs tracking-wide uppercase">
                <Ticket className="size-3.5" />
                Ticket d&apos;accueil
              </p>
              <p className="thermal-number text-5xl font-bold tracking-tight tabular-nums">
                {ticket.number}
              </p>
              <div className="flex items-center justify-center gap-2 text-xs">
                <span className="text-muted-foreground">{copy.printLabel}</span>
              </div>
            </div>

            <div className="grid gap-2 text-left text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Patient</span>
                <span className="text-right font-medium">{ticket.patientName}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Praticien</span>
                <span className="text-right font-medium">{ticket.doctorName ?? "Non précisé"}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Service</span>
                <span className="text-right font-medium">
                  {ticket.services.length > 0 ? ticket.services.join(", ") : "Non précisé"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Type de visite</span>
                <span className="text-right font-medium">
                  {VISIT_TYPE_LABEL[ticket.visitType] ?? ticket.visitType}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Arrivée</span>
                <span className="text-right font-medium">{formatSlotTime(ticket.createdAt)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Date</span>
                <span className="text-right font-medium capitalize">
                  {formatIsoDateLong(ticket.ticketDate)}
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
    </div>
  );
}
