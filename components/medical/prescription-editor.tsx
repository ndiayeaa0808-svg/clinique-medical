"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Plus, Save, Send, Trash2 } from "lucide-react";
import { useFormStatus } from "react-dom";

import { DraftConflictPanel } from "@/components/medical/conflict-panel";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  issuePrescriptionFormAction,
  savePrescriptionDraftFormAction,
} from "@/lib/actions/prescriptions";
import { useIsClient } from "@/lib/client/use-is-client";
import {
  clearDraftSnapshot,
  readDraftSnapshot,
  saveDraftSnapshot,
  type StoredDraftSnapshot,
} from "@/lib/medical/draft-snapshot";
import type { VersionConflict } from "@/lib/medical/versioning";
import { isOfflineOperation, type OfflineOperation } from "@/lib/offline/operations";
import { discardBlockedOfflineEntries } from "@/lib/offline/queue";
import type { MedicationCatalogRow } from "@/types/database";

export type PrescriptionItemDraft = {
  catalogMedicationId: string;
  medicationName: string;
  presentation: string;
  dosage: string;
  form: string;
  route: string;
  frequency: string;
  duration: string;
  quantity: string;
  instructions: string;
};

function emptyItem(): PrescriptionItemDraft {
  return {
    catalogMedicationId: "",
    medicationName: "",
    presentation: "",
    dosage: "",
    form: "",
    route: "",
    frequency: "",
    duration: "",
    quantity: "",
    instructions: "",
  };
}

type LocalPrescriptionDraft = {
  generalInstructions: string;
  items: PrescriptionItemDraft[];
};

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parseLocalDraft(snapshot: StoredDraftSnapshot | null): LocalPrescriptionDraft | null {
  if (!snapshot) {
    return null;
  }
  const payloadEntry = snapshot.entries.find(([key]) => key === "payload");
  if (!payloadEntry) {
    return null;
  }
  try {
    const parsed = JSON.parse(payloadEntry[1]) as {
      generalInstructions?: unknown;
      items?: unknown;
    };
    const items = Array.isArray(parsed.items)
      ? parsed.items.map((raw) => {
          const item = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
          return {
            catalogMedicationId: stringValue(item.catalogMedicationId),
            medicationName: stringValue(item.medicationName),
            presentation: stringValue(item.presentation),
            dosage: stringValue(item.dosage),
            form: stringValue(item.form),
            route: stringValue(item.route),
            frequency: stringValue(item.frequency),
            duration: stringValue(item.duration),
            quantity: stringValue(item.quantity),
            instructions: stringValue(item.instructions),
          };
        })
      : [];
    return {
      generalInstructions: stringValue(parsed.generalInstructions),
      items: items.length > 0 ? items : [emptyItem()],
    };
  } catch {
    return null;
  }
}

function summarizeItems(items: PrescriptionItemDraft[]): string {
  return items
    .filter((item) =>
      Object.values(item).some((value) => typeof value === "string" && value.trim() !== ""),
    )
    .map((item, index) => {
      const details = [
        item.presentation,
        item.dosage,
        item.frequency,
        item.duration,
        item.quantity ? `Qté : ${item.quantity}` : "",
        item.form,
        item.route,
        item.instructions,
      ].filter(Boolean);
      return `${index + 1}. ${item.medicationName || "(médicament non renseigné)"}${
        details.length > 0 ? ` — ${details.join(" · ")}` : ""
      }`;
    })
    .join("\n");
}

const PRESCRIPTION_CONFLICT_OPERATIONS: OfflineOperation[] = [
  "save_prescription_draft",
  "issue_prescription",
];

function SubmitButtons({ canIssue }: { canIssue: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="submit"
        variant={canIssue ? "outline" : "default"}
        formAction={savePrescriptionDraftFormAction}
        data-offline-op="save_prescription_draft"
        disabled={pending}
      >
        <Save className="size-4" />
        {pending ? "Enregistrement…" : "Enregistrer le brouillon"}
      </Button>
      {canIssue ? (
        <Button
          type="submit"
          formAction={issuePrescriptionFormAction}
          data-offline-op="issue_prescription"
          disabled={pending}
        >
          <Send className="size-4" />
          Émettre l&apos;ordonnance
        </Button>
      ) : null}
    </div>
  );
}

export function PrescriptionEditor({
  consultationId,
  prescriptionId,
  initialGeneralInstructions,
  initialItems,
  catalog,
  redirectTo,
  version,
  conflict,
}: {
  consultationId: string;
  prescriptionId?: string | null;
  initialGeneralInstructions?: string | null;
  initialItems?: PrescriptionItemDraft[];
  catalog: MedicationCatalogRow[];
  redirectTo: string;
  version?: number | null;
  conflict?: VersionConflict | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const resubmitRef = useRef<HTMLButtonElement>(null);
  const serverItems =
    initialItems && initialItems.length > 0 ? initialItems : [emptyItem()];
  const [generalInstructions, setGeneralInstructions] = useState(
    initialGeneralInstructions ?? "",
  );
  const [items, setItems] = useState<PrescriptionItemDraft[]>(serverItems);
  const [currentVersion, setCurrentVersion] = useState<number | null>(version ?? null);
  const [resubmitting, setResubmitting] = useState(false);
  const isClient = useIsClient();

  const relevantConflict =
    conflict &&
    prescriptionId &&
    conflict.entity === "prescription" &&
    conflict.id === prescriptionId &&
    (conflict.operation === undefined ||
      PRESCRIPTION_CONFLICT_OPERATIONS.includes(conflict.operation as OfflineOperation))
      ? conflict
      : null;
  const snapshot: StoredDraftSnapshot | null =
    isClient && relevantConflict && prescriptionId
      ? readDraftSnapshot("prescription", prescriptionId)
      : null;

  const localDraft = parseLocalDraft(snapshot);
  const serverVersion = version ?? relevantConflict?.currentVersion ?? null;

  function handleBeforeSubmit(formData: FormData, chosenOperation: OfflineOperation) {
    if (!prescriptionId) {
      return;
    }
    const entries: [string, string][] = [];
    formData.forEach((value, key) => {
      if (typeof value === "string") {
        entries.push([key, value]);
      }
    });
    saveDraftSnapshot("prescription", prescriptionId, chosenOperation, entries);
  }

  function handleKeepMine() {
    if (!localDraft || !prescriptionId || serverVersion === null || resubmitting) {
      return;
    }
    setResubmitting(true);
    discardBlockedOfflineEntries({
      operations: PRESCRIPTION_CONFLICT_OPERATIONS,
      recordId: prescriptionId,
    });
    setGeneralInstructions(localDraft.generalInstructions);
    setItems(localDraft.items);
    setCurrentVersion(serverVersion);
    window.setTimeout(() => {
      resubmitRef.current?.click();
      setResubmitting(false);
    }, 120);
  }

  function handleUseServer() {
    if (!prescriptionId) {
      return;
    }
    discardBlockedOfflineEntries({
      operations: PRESCRIPTION_CONFLICT_OPERATIONS,
      recordId: prescriptionId,
    });
    clearDraftSnapshot("prescription", prescriptionId);
    setGeneralInstructions(initialGeneralInstructions ?? "");
    setItems(serverItems);
    setCurrentVersion(serverVersion);
    const target = new URL(window.location.href);
    target.search = "";
    router.replace(`${pathname}${target.search}`);
    router.refresh();
  }

  function updateItem(index: number, patch: Partial<PrescriptionItemDraft>) {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
  }

  function applyCatalog(index: number, catalogId: string) {
    const selected = catalog.find((entry) => entry.id === catalogId);
    if (!selected) {
      updateItem(index, { catalogMedicationId: "" });
      return;
    }
    const presentation =
      selected.presentation ??
      [selected.dosage, selected.form].filter(Boolean).join(" ") ??
      "";
    updateItem(index, {
      catalogMedicationId: selected.id,
      medicationName: selected.name,
      presentation,
      form: selected.form ?? "",
      route: selected.route ?? "",
    });
  }

  function addItem() {
    if (items.length >= 30) return;
    setItems((current) => [...current, emptyItem()]);
  }

  function removeItem(index: number) {
    setItems((current) =>
      current.length <= 1 ? current : current.filter((_, itemIndex) => itemIndex !== index),
    );
  }

  const payload = JSON.stringify({
    prescriptionId: prescriptionId ?? "",
    consultationId,
    ...(currentVersion !== null ? { expectedVersion: currentVersion } : {}),
    generalInstructions,
    items,
  });

  return (
    <OfflineForm
      operation="issue_prescription"
      className="grid gap-4"
      onBeforeSubmit={handleBeforeSubmit}
    >
      <input type="hidden" name="payload" value={payload} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      {currentVersion !== null ? (
        <input type="hidden" name="expectedVersion" value={String(currentVersion)} />
      ) : null}

      {relevantConflict ? (
        <DraftConflictPanel
          entityLabel="ordonnance"
          message={relevantConflict.message}
          localVersion={relevantConflict.expectedVersion}
          serverVersion={serverVersion ?? relevantConflict.currentVersion}
          fields={[
            {
              key: "generalInstructions",
              label: "Instructions générales",
              local: localDraft?.generalInstructions ?? "",
              server: initialGeneralInstructions ?? "",
            },
            {
              key: "items",
              label: "Médicaments",
              local: localDraft ? summarizeItems(localDraft.items) : "",
              server: summarizeItems(serverItems),
            },
          ]}
          actions={
            <>
              <Button
                type="button"
                onClick={handleKeepMine}
                disabled={!localDraft || serverVersion === null || resubmitting}
                title={
                  localDraft
                    ? undefined
                    : "Aucune saisie locale disponible dans cet onglet : utilisez la version serveur."
                }
              >
                {resubmitting ? "Nouvelle tentative…" : "Conserver ma saisie"}
              </Button>
              <Button type="button" variant="outline" onClick={handleUseServer}>
                Utiliser la version serveur
              </Button>
            </>
          }
        />
      ) : null}

      <div className="grid gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Médicaments prescrits</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addItem}
            disabled={items.length >= 30}
          >
            <Plus className="size-4" />
            Ajouter un médicament
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">
          Le catalogue renseigne le nom, la présentation et la voie. La posologie (dosage,
          fréquence, durée) reste à saisir par le médecin.
        </p>
      </div>

      <div className="grid gap-3">
        {items.map((item, index) => (
          <div
            key={index}
            className="grid gap-3 rounded-lg border p-3 sm:p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Médicament {index + 1}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeItem(index)}
                disabled={items.length <= 1}
                aria-label={`Supprimer le médicament ${index + 1}`}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>

            {catalog.length > 0 ? (
              <div className="grid gap-2">
                <Label htmlFor={`catalogMedication-${index}`} className="text-xs">
                  Choisir dans le catalogue (optionnel)
                </Label>
                <select
                  id={`catalogMedication-${index}`}
                  value={item.catalogMedicationId}
                  onChange={(event) => applyCatalog(index, event.target.value)}
                  className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                >
                  <option value="">Saisie libre</option>
                  {catalog.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {[entry.name, entry.dosage, entry.form].filter(Boolean).join(" — ")}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor={`medicationName-${index}`} className="text-xs">
                  Médicament *
                </Label>
                <Input
                  id={`medicationName-${index}`}
                  value={item.medicationName}
                  onChange={(event) => updateItem(index, { medicationName: event.target.value })}
                  maxLength={200}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`presentation-${index}`} className="text-xs">
                  Présentation
                </Label>
                <Input
                  id={`presentation-${index}`}
                  value={item.presentation}
                  onChange={(event) => updateItem(index, { presentation: event.target.value })}
                  maxLength={300}
                  placeholder="Ex. : 500 mg, comprimé"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`dosage-${index}`} className="text-xs">
                  Dosage / posologie *
                </Label>
                <Input
                  id={`dosage-${index}`}
                  value={item.dosage}
                  onChange={(event) => updateItem(index, { dosage: event.target.value })}
                  maxLength={200}
                  placeholder="Ex. : 1 comprimé"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`frequency-${index}`} className="text-xs">
                  Fréquence *
                </Label>
                <Input
                  id={`frequency-${index}`}
                  value={item.frequency}
                  onChange={(event) => updateItem(index, { frequency: event.target.value })}
                  maxLength={200}
                  placeholder="Ex. : matin et soir"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`duration-${index}`} className="text-xs">
                  Durée *
                </Label>
                <Input
                  id={`duration-${index}`}
                  value={item.duration}
                  onChange={(event) => updateItem(index, { duration: event.target.value })}
                  maxLength={200}
                  placeholder="Ex. : 7 jours"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`quantity-${index}`} className="text-xs">
                  Quantité
                </Label>
                <Input
                  id={`quantity-${index}`}
                  value={item.quantity}
                  onChange={(event) => updateItem(index, { quantity: event.target.value })}
                  maxLength={100}
                  placeholder="Ex. : 1 boîte"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`form-${index}`} className="text-xs">
                  Forme
                </Label>
                <Input
                  id={`form-${index}`}
                  value={item.form}
                  onChange={(event) => updateItem(index, { form: event.target.value })}
                  maxLength={100}
                  placeholder="Ex. : comprimé"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`route-${index}`} className="text-xs">
                  Voie
                </Label>
                <Input
                  id={`route-${index}`}
                  value={item.route}
                  onChange={(event) => updateItem(index, { route: event.target.value })}
                  maxLength={100}
                  placeholder="Ex. : orale"
                />
              </div>
              <div className="grid gap-2 md:col-span-2">
                <Label htmlFor={`instructions-${index}`} className="text-xs">
                  Instructions particulières
                </Label>
                <Input
                  id={`instructions-${index}`}
                  value={item.instructions}
                  onChange={(event) => updateItem(index, { instructions: event.target.value })}
                  maxLength={500}
                  placeholder="Ex. : à prendre au cours du repas"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="generalInstructions">Instructions générales</Label>
        <Textarea
          id="generalInstructions"
          value={generalInstructions}
          onChange={(event) => setGeneralInstructions(event.target.value)}
          rows={3}
          maxLength={4000}
          placeholder="Consignes communes à l'ordonnance (optionnel)"
        />
      </div>

      <p className="text-muted-foreground text-xs">
        Le brouillon peut rester incomplet. L&apos;émission exige pour chaque ligne le médicament,
        le dosage, la fréquence et la durée.
      </p>

      <SubmitButtons canIssue />

      {relevantConflict ? (
        <button
          ref={resubmitRef}
          type="button"
          data-offline-op={
            snapshot && isOfflineOperation(snapshot.operation)
              ? snapshot.operation
              : "issue_prescription"
          }
          data-offline-label="Ordonnance (ma version)"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />
      ) : null}
    </OfflineForm>
  );
}
