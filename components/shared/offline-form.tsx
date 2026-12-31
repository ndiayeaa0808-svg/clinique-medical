"use client";

import { useState, type FormHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { OfflineReceiptDialog } from "@/components/reception/offline-receipt-dialog";
import { OfflineTicketDialog } from "@/components/reception/offline-ticket-dialog";
import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import { notifyOfflineDataRefreshed } from "@/lib/offline/events";
import {
  enqueueOfflineReceptionAction,
  flushOfflineQueueEntry,
  formDataToEntries,
} from "@/lib/offline/queue";
import {
  isOfflineOperation,
  OFFLINE_OPERATION_LABELS,
  type OfflineOperation,
} from "@/lib/offline/operations";
import {
  createOfflineReceipt,
  type OfflineReceipt,
  type OfflineReceiptDraft,
} from "@/lib/offline/receipts";
import {
  createOfflineTicket,
  type OfflineTicket,
  type OfflineTicketDraft,
} from "@/lib/offline/tickets";

type OfflineFormProps = Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  operation: OfflineOperation;
  label?: string;
  children: ReactNode;
  onQueued?: () => void;
  /**
   * Appelé avant la mise en file (synchronisation ou hors ligne) avec les
   * données du formulaire. Permet de mémoriser un brouillon local pour la
   * résolution des conflits de version.
   */
  onBeforeSubmit?: (formData: FormData, operation: OfflineOperation) => void;
  /**
   * Validation locale exécutée avant toute mise en file ou synchronisation.
   * Retourne un message d'erreur pour bloquer l'envoi, ou null si valide.
   */
  validate?: (formData: FormData) => string | null;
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
  /**
   * Construit le brouillon d'un reçu de paiement provisoire lorsqu'une action
   * d'encaissement est mise en file hors ligne (ou en attente de synchronisation).
   */
  buildOfflineReceipt?: (formData: FormData) => OfflineReceiptDraft | null;
  /**
   * Permet au parent de conserver et d'afficher le reçu même si le formulaire
   * est remonté pour être réinitialisé (clé React / version de formulaire).
   */
  onOfflineReceipt?: (receipt: OfflineReceipt) => void;
};

/**
 * Formulaire de la réception tolérant aux coupures réseau :
 * - enregistre immédiatement la soumission dans la file locale persistante ;
 * - tente la synchronisation sans bloquer l'interface si le réseau manque ;
 * - rejoue automatiquement les actions en attente au retour de la connexion.
 */
export function OfflineForm({
  operation,
  label,
  children,
  onQueued,
  onBeforeSubmit,
  validate,
  buildOfflineTicket,
  onOfflineTicket,
  buildOfflineReceipt,
  onOfflineReceipt,
  ...formProps
}: OfflineFormProps) {
  const router = useRouter();
  const [internalTicket, setInternalTicket] = useState<OfflineTicket | null>(null);
  const [internalReceipt, setInternalReceipt] = useState<OfflineReceipt | null>(null);

  function prepareOfflineDocuments(formData: FormData, queueEntryId: string) {
    if (buildOfflineTicket) {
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

    if (buildOfflineReceipt) {
      try {
        const draft = buildOfflineReceipt(formData);
        if (draft) {
          const receipt = createOfflineReceipt(draft, queueEntryId);
          if (onOfflineReceipt) {
            onOfflineReceipt(receipt);
          } else {
            setInternalReceipt(receipt);
          }
        }
      } catch (error) {
        console.error("Reçu provisoire hors ligne non généré", error);
      }
    }
  }

  async function submitWithOperation(
    chosenOperation: OfflineOperation,
    formData: FormData,
    chosenLabel?: string,
  ) {
    const resolvedLabel = chosenLabel ?? label ?? OFFLINE_OPERATION_LABELS[chosenOperation];
    if (validate) {
      let validationError: string | null = null;
      try {
        validationError = validate(formData);
      } catch (error) {
        console.error("Validation locale impossible", error);
        validationError = "Veuillez vérifier les informations saisies.";
      }
      if (validationError) {
        toast.error(`${resolvedLabel} impossible`, { description: validationError });
        return;
      }
    }
    try {
      onBeforeSubmit?.(formData, chosenOperation);
    } catch (error) {
      console.error("Brouillon local non mémorisé", error);
    }
    const entry = enqueueOfflineReceptionAction({
      operation: chosenOperation,
      entries: formDataToEntries(formData),
      label: resolvedLabel,
    });

    if (isEffectivelyOffline()) {
      prepareOfflineDocuments(formData, entry.id);
      onQueued?.();
      toast.success("Enregistré hors connexion", {
        description: `${resolvedLabel} sera synchronisé automatiquement au retour d'Internet.`,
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
      notifyOfflineDataRefreshed();
      return;
    }

    if (result.retryable) {
      prepareOfflineDocuments(formData, entry.id);
      onQueued?.();
      toast.info("Enregistré localement", {
        description: `${resolvedLabel} est en attente de synchronisation dès que le serveur sera joignable.`,
      });
      return;
    }

    if (result.redirectTo) {
      router.push(result.redirectTo);
      return;
    }

    toast.error(`${resolvedLabel} impossible`, {
      description: result.error ?? "Veuillez vérifier les informations saisies.",
    });
  }

  function handleAction(formData: FormData) {
    return submitWithOperation(operation, formData, label);
  }

  function handleClickCapture(event: MouseEvent<HTMLFormElement>) {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button = target.closest<HTMLElement>("button[data-offline-op], input[data-offline-op]");
    const equippedOperation = button?.dataset.offlineOp;
    if (!button || !isOfflineOperation(equippedOperation)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const fieldName = button.getAttribute("name");
    if (fieldName) {
      formData.append(fieldName, button.getAttribute("value") ?? "");
    }
    void submitWithOperation(
      equippedOperation,
      formData,
      button.dataset.offlineLabel ?? label,
    );
  }

  return (
    <>
      <form
        action={handleAction}
        onClickCapture={handleClickCapture}
        data-offline-queue="1"
        {...formProps}
      >
        {children}
      </form>
      {!onOfflineTicket && internalTicket ? (
        <OfflineTicketDialog
          ticket={internalTicket}
          onClose={() => {
            setInternalTicket(null);
            setInternalReceipt(null);
          }}
          onNext={!onOfflineReceipt && internalReceipt ? () => setInternalTicket(null) : undefined}
          nextLabel={
            !onOfflineReceipt && internalReceipt ? "Suivant : reçu de paiement" : undefined
          }
        />
      ) : !onOfflineReceipt && internalReceipt ? (
        <OfflineReceiptDialog receipt={internalReceipt} onClose={() => setInternalReceipt(null)} />
      ) : null}
    </>
  );
}
