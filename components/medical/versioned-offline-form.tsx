"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";

import { DraftConflictPanel } from "@/components/medical/conflict-panel";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { useIsClient } from "@/lib/client/use-is-client";
import {
  clearDraftSnapshot,
  entriesToRecord,
  readDraftSnapshot,
  saveDraftSnapshot,
  type StoredDraftSnapshot,
} from "@/lib/medical/draft-snapshot";
import { type VersionConflict } from "@/lib/medical/versioning";
import { discardBlockedOfflineEntries } from "@/lib/offline/queue";
import { type OfflineOperation, isOfflineOperation } from "@/lib/offline/operations";

export type VersionedServerField = {
  name: string;
  label: string;
  value: string;
};

const IGNORED_SNAPSHOT_FIELDS = new Set(["expectedVersion"]);

function restoreFormValues(form: HTMLFormElement, snapshot: StoredDraftSnapshot): void {
  const record = entriesToRecord(snapshot.entries);
  for (const [name, value] of Object.entries(record)) {
    if (IGNORED_SNAPSHOT_FIELDS.has(name) || name === "payload") {
      continue;
    }
    const element = form.elements.namedItem(name);
    if (
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement
    ) {
      element.value = value;
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
}

/**
 * Formulaire versionné : transmet la version attendue (champ caché), mémorise
 * la dernière saisie locale et, en cas de conflit, compare explicitement les
 * deux versions sans fusion automatique.
 */
export function VersionedOfflineForm({
  operation,
  recordId,
  expectedVersion,
  serverVersion,
  serverFields,
  conflict,
  keepMine = true,
  className,
  children,
}: {
  operation: OfflineOperation;
  recordId: string;
  expectedVersion: number;
  serverVersion: number;
  serverFields: VersionedServerField[];
  conflict: VersionConflict | null;
  keepMine?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const resubmitRef = useRef<HTMLButtonElement>(null);
  const [resubmitting, setResubmitting] = useState(false);
  const isClient = useIsClient();

  const relevantConflict =
    conflict &&
    conflict.entity === "consultation" &&
    conflict.id === recordId &&
    (conflict.operation === operation || conflict.operation === undefined)
      ? conflict
      : null;
  const snapshot =
    isClient && relevantConflict ? readDraftSnapshot("consultation", recordId) : null;

  const conflictOperations: OfflineOperation[] = [operation];
  if (
    relevantConflict?.operation &&
    relevantConflict.operation !== operation &&
    isOfflineOperation(relevantConflict.operation)
  ) {
    conflictOperations.push(relevantConflict.operation);
  }

  function handleBeforeSubmit(formData: FormData, chosenOperation: OfflineOperation) {
    const entries: [string, string][] = [];
    formData.forEach((value, key) => {
      if (typeof value === "string") {
        entries.push([key, value]);
      }
    });
    saveDraftSnapshot("consultation", recordId, chosenOperation, entries);
  }

  function handleKeepMine() {
    if (!snapshot || resubmitting || !resubmitRef.current?.form) {
      return;
    }
    setResubmitting(true);
    discardBlockedOfflineEntries({ operations: conflictOperations, recordId });
    const capturedSnapshot = snapshot;
    const storedOperation = isOfflineOperation(capturedSnapshot.operation)
      ? capturedSnapshot.operation
      : operation;
    window.setTimeout(() => {
      const trigger = resubmitRef.current;
      const form = trigger?.form;
      if (trigger && form) {
        restoreFormValues(form, capturedSnapshot);
        const versionField = form.elements.namedItem("expectedVersion");
        if (versionField instanceof HTMLInputElement) {
          versionField.value = String(serverVersion);
        }
        trigger.dataset.offlineOp = storedOperation;
        trigger.click();
      }
      setResubmitting(false);
    }, 80);
  }

  function handleUseServer() {
    discardBlockedOfflineEntries({ operations: conflictOperations, recordId });
    clearDraftSnapshot("consultation", recordId);
    const target = new URL(window.location.href);
    target.search = "";
    router.replace(`${pathname}${target.search}`);
    router.refresh();
  }

  return (
    <OfflineForm operation={operation} className={className} onBeforeSubmit={handleBeforeSubmit}>
      <input type="hidden" name="expectedVersion" defaultValue={String(expectedVersion)} />

      {relevantConflict ? (
        <DraftConflictPanel
          entityLabel={`consultation (version ${serverVersion} sur le serveur)`}
          message={relevantConflict.message}
          localVersion={relevantConflict.expectedVersion}
          serverVersion={serverVersion}
          fields={serverFields.map((field) => {
            const localRecord = snapshot ? entriesToRecord(snapshot.entries) : {};
            return {
              key: field.name,
              label: field.label,
              local: localRecord[field.name] ?? "",
              server: field.value,
            };
          })}
          actions={
            <>
              {keepMine ? (
                <Button
                  type="button"
                  onClick={handleKeepMine}
                  disabled={!snapshot || resubmitting}
                  title={
                    snapshot
                      ? undefined
                      : "Aucune saisie locale disponible dans cet onglet : rechargez la version serveur."
                  }
                >
                  {resubmitting ? "Nouvelle tentative…" : "Conserver ma saisie"}
                </Button>
              ) : null}
              <Button
                type="button"
                variant={keepMine ? "outline" : "default"}
                onClick={handleUseServer}
              >
                {keepMine ? "Utiliser la version serveur" : "Recharger la version serveur"}
              </Button>
            </>
          }
        />
      ) : null}

      {children}

      {relevantConflict && keepMine ? (
        <button
          ref={resubmitRef}
          type="button"
          data-offline-op={operation}
          data-offline-label="Brouillon de consultation (ma version)"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />
      ) : null}
    </OfflineForm>
  );
}
