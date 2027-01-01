"use client";

import { useEffect, type ReactNode } from "react";

import { OfflineForm } from "@/components/shared/offline-form";
import { prefetchOfflineClinicLogo } from "@/lib/offline/clinic-logo";
import type { OfflineReceptionOperation } from "@/lib/offline/operations";
import { buildOfflineReceiptDraft, type OfflineReceiptDraft } from "@/lib/offline/receipts";

/**
 * Formulaire d'encaissement rattaché à un reçu provisoire imprimable hors ligne.
 * Le brouillon de base est sérialisable afin de pouvoir être préparé côté serveur.
 */
export function OfflineReceiptForm({
  operation,
  label,
  className,
  receipt,
  children,
}: {
  operation: OfflineReceptionOperation;
  label?: string;
  className?: string;
  receipt: OfflineReceiptDraft;
  children: ReactNode;
}) {
  useEffect(() => {
    void prefetchOfflineClinicLogo(receipt.logoUrl);
  }, [receipt.logoUrl]);

  return (
    <OfflineForm
      operation={operation}
      label={label}
      className={className}
      buildOfflineReceipt={(formData) => buildOfflineReceiptDraft(formData, receipt)}
    >
      {children}
    </OfflineForm>
  );
}
