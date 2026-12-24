"use client";

import type { FormHTMLAttributes, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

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

type OfflineFormProps = Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  operation: OfflineReceptionOperation;
  label?: string;
  children: ReactNode;
  onQueued?: () => void;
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
  ...formProps
}: OfflineFormProps) {
  const router = useRouter();

  async function handleAction(formData: FormData) {
    const entry = enqueueOfflineReceptionAction({
      operation,
      entries: formDataToEntries(formData),
      label,
    });

    if (isEffectivelyOffline()) {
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
    <form action={handleAction} data-offline-queue="1" {...formProps}>
      {children}
    </form>
  );
}
