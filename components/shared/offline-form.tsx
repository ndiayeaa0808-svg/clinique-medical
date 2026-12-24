"use client";

import { useState, type FormHTMLAttributes, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { OfflineTicketDialog } from "@/components/reception/offline-ticket-dialog";
import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import {
  enqueueOfflineReceptionAction,
  flushOfflineQueueEntry,
  formDataToEntries,
} from "@/lib/offline/queue";
import {
  OFFLINE_RECEPTION_OPERATION_LABELS,
  type OfflineReceptionOperation,
} from "@/lib/offline/operations";
import {
  createOfflineTicket,
  type OfflineTicket,
  type OfflineTicketDraft,
} from "@/lib/offline/tickets";

type OfflineFormProps = Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  operation: OfflineReceptionOperation;
  label?: string;
  children: ReactNode;
  onQueued?: () => void;
  /**
   * Construit le brouillon d'un ticket provisoire lorsqu'une action est mise en
   * file hors ligne (ou en attente de synchronisation), afin de l'imprimer tout de suite.
   */
  buildOfflineTicket?: (formData: FormData) => OfflineTicketDraft | null;
  /**
   * Permet au parent de conserver et d'afficher le ticket même si le formulaire
   * est remonté pour être réinitialisé (clé React / version de formulaire).
   */
  onOfflineTicket?: (ticket: OfflineTicket) => void;
};

/**
 * Formulaire de la réception tolérant aux coupures réseau :
 * - enregistre immédiatement la soumission dans la file locale persistante ;
 * - tente la synchronisation sans bloquer l'interface si le réseau manque ;
 * - rejoue automatiquement les actions en attente au retour de la connexion.
 */
export function OfflineForm({
  operation,
  label = OFFLINE_RECEPTION_OPERATION_LABELS[operation],
  children,
  onQueued,
  buildOfflineTicket,
  onOfflineTicket,
  ...formProps
}: OfflineFormProps) {
  const router = useRouter();
  const [internalTicket, setInternalTicket] = useState<OfflineTicket | null>(null);

  function prepareOfflineTicket(formData: FormData, queueEntryId: string) {
    if (!buildOfflineTicket) {
      return;
    }
    try {
      const draft = buildOfflineTicket(formData);
      if (draft) {
        const ticket = createOfflineTicket(draft, queueEntryId);
        if (onOfflineTicket) {
          onOfflineTicket(ticket);
        } else {
          setInternalTicket(ticket);
        }
      }
    } catch (error) {
      console.error("Ticket provisoire hors ligne non généré", error);
    }
  }

  async function handleAction(formData: FormData) {
    const entry = enqueueOfflineReceptionAction({
      operation,
      entries: formDataToEntries(formData),
      label,
    });

    if (isEffectivelyOffline()) {
      prepareOfflineTicket(formData, entry.id);
      onQueued?.();
      toast.success("Enregistré hors connexion", {
        description: `${label} sera synchronisé automatiquement au retour d'Internet.`,
      });
      return;
    }

    const result = await flushOfflineQueueEntry(entry.id);

    if (result.ok) {
      onQueued?.();
      if (result.redirectTo) {
        router.push(result.redirectTo);
      } else {
        router.refresh();
      }
      return;
    }

    if (result.retryable) {
      prepareOfflineTicket(formData, entry.id);
      onQueued?.();
      toast.info("Enregistré localement", {
        description: `${label} est en attente de synchronisation dès que le serveur sera joignable.`,
      });
      return;
    }

    if (result.redirectTo) {
      router.push(result.redirectTo);
      return;
    }

    toast.error(`${label} impossible`, {
      description: result.error ?? "Veuillez vérifier les informations saisies.",
    });
  }

  return (
    <>
      <form action={handleAction} data-offline-queue="1" {...formProps}>
        {children}
      </form>
      {!onOfflineTicket && internalTicket ? (
        <OfflineTicketDialog ticket={internalTicket} onClose={() => setInternalTicket(null)} />
      ) : null}
    </>
  );
}
