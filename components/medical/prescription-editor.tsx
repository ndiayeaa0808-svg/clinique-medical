"use client";

import { useState } from "react";
import { Plus, Save, Send, Trash2 } from "lucide-react";
import { useFormStatus } from "react-dom";

import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  issuePrescriptionFormAction,
  savePrescriptionDraftFormAction,
} from "@/lib/actions/prescriptions";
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
}: {
  consultationId: string;
  prescriptionId?: string | null;
  initialGeneralInstructions?: string | null;
  initialItems?: PrescriptionItemDraft[];
  catalog: MedicationCatalogRow[];
  redirectTo: string;
}) {
  const [generalInstructions, setGeneralInstructions] = useState(
    initialGeneralInstructions ?? "",
  );
  const [items, setItems] = useState<PrescriptionItemDraft[]>(
    initialItems && initialItems.length > 0 ? initialItems : [emptyItem()],
  );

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
    generalInstructions,
    items,
  });

  return (
      <OfflineForm operation="issue_prescription" className="grid gap-4">
      <input type="hidden" name="payload" value={payload} />
      <input type="hidden" name="redirectTo" value={redirectTo} />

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
      </OfflineForm>
  );
}
