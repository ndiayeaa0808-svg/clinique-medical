"use client";

import { useMemo, useState } from "react";
import { Plus, Send, Trash2 } from "lucide-react";

import { PatientPicker, type PatientPickerOption } from "@/components/medical/patient-picker";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createDirectPrescriptionFormAction } from "@/lib/actions/prescriptions";
import type { MedicationCatalogRow } from "@/types/database";

type ItemDraft = {
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
};

function emptyItem(): ItemDraft {
  return {
    medicationName: "",
    dosage: "",
    frequency: "",
    duration: "",
    instructions: "",
  };
}

export function SimplePrescriptionForm({
  patients,
  fixedPatient,
  catalog,
  redirectTo,
}: {
  patients: PatientPickerOption[];
  fixedPatient?: PatientPickerOption | null;
  catalog: MedicationCatalogRow[];
  redirectTo: string;
}) {
  const [patientId, setPatientId] = useState(fixedPatient?.id ?? "");
  const [generalInstructions, setGeneralInstructions] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([emptyItem()]);

  const medicationNames = useMemo(
    () => [...new Set(catalog.map((entry) => entry.name))].sort((a, b) => a.localeCompare(b)),
    [catalog],
  );

  function updateItem(index: number, patch: Partial<ItemDraft>) {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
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
    patientId,
    generalInstructions,
    items: items.map((item) => {
      const match = catalog.find(
        (entry) => entry.name.trim().toLowerCase() === item.medicationName.trim().toLowerCase(),
      );
      const presentation =
        match?.presentation ?? [match?.dosage, match?.form].filter(Boolean).join(" ");
      return {
        catalogMedicationId: match?.id ?? "",
        medicationName: item.medicationName,
        presentation: (presentation ?? "").slice(0, 300),
        dosage: item.dosage,
        form: (match?.form ?? "").slice(0, 100),
        route: (match?.route ?? "").slice(0, 100),
        frequency: item.frequency,
        duration: item.duration,
        quantity: "",
        instructions: item.instructions,
      };
    }),
  });

  return (
    <form action={createDirectPrescriptionFormAction} className="grid gap-6">
      <input type="hidden" name="payload" value={payload} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <datalist id="medication-options">
        {medicationNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <div className="grid gap-2">
        <p className="text-sm font-medium">Patient</p>
        {fixedPatient ? (
          <div className="bg-muted/40 rounded-md border p-3 text-sm">
            <span className="font-medium">
              {fixedPatient.firstName} {fixedPatient.lastName}
            </span>
            <span className="text-muted-foreground"> · {fixedPatient.patientNumber}</span>
          </div>
        ) : (
          <PatientPicker patients={patients} value={patientId} onChange={setPatientId} />
        )}
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid gap-0.5">
            <p className="text-sm font-medium">Médicaments</p>
            <p className="text-muted-foreground text-xs">
              Saisissez le médicament, la posologie, la fréquence et la durée.
            </p>
          </div>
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

        {items.map((item, index) => (
          <div key={index} className="grid gap-3 rounded-lg border p-3 sm:p-4">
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

            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-2 md:col-span-2">
                <Label htmlFor={`medicationName-${index}`} className="text-xs">
                  Médicament *
                </Label>
                <Input
                  id={`medicationName-${index}`}
                  list="medication-options"
                  value={item.medicationName}
                  onChange={(event) => updateItem(index, { medicationName: event.target.value })}
                  maxLength={200}
                  placeholder="Ex. : Paracétamol"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`dosage-${index}`} className="text-xs">
                  Posologie *
                </Label>
                <Input
                  id={`dosage-${index}`}
                  value={item.dosage}
                  onChange={(event) => updateItem(index, { dosage: event.target.value })}
                  maxLength={200}
                  placeholder="Ex. : 1 comprimé"
                  required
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
                  placeholder="Ex. : 3 fois par jour"
                  required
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
                  placeholder="Ex. : 5 jours"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`instructions-${index}`} className="text-xs">
                  Consignes (facultatif)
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
        <Label htmlFor="generalInstructions">Instructions générales (facultatif)</Label>
        <Textarea
          id="generalInstructions"
          value={generalInstructions}
          onChange={(event) => setGeneralInstructions(event.target.value)}
          rows={2}
          maxLength={4000}
          placeholder="Recommandations communes à tous les médicaments"
        />
      </div>

      <div className="flex justify-end">
        <SubmitButton disabled={!patientId} pendingLabel="Émission en cours...">
          <Send className="size-4" />
          Émettre et imprimer
        </SubmitButton>
      </div>
    </form>
  );
}
