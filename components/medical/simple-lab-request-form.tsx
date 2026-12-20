"use client";

import { useMemo, useState } from "react";
import { Plus, Send, X } from "lucide-react";

import { PatientPicker, type PatientPickerOption } from "@/components/medical/patient-picker";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createDirectLabRequestFormAction } from "@/lib/actions/prescriptions";
import type { LabExamCatalogRow, LabRequestPriority } from "@/types/database";

function catalogNotes(entry: LabExamCatalogRow): string {
  const parts: string[] = [];
  if (entry.sample_type) parts.push(`Prélèvement : ${entry.sample_type}`);
  if (entry.preparation) parts.push(`Préparation : ${entry.preparation}`);
  return parts.join(". ").slice(0, 300);
}

export function SimpleLabRequestForm({
  patients,
  fixedPatient,
  catalog,
  redirectTo,
}: {
  patients: PatientPickerOption[];
  fixedPatient?: PatientPickerOption | null;
  catalog: LabExamCatalogRow[];
  redirectTo: string;
}) {
  const [patientId, setPatientId] = useState(fixedPatient?.id ?? "");
  const [priority, setPriority] = useState<LabRequestPriority>("normal");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [otherExams, setOtherExams] = useState<string[]>([]);
  const [customExam, setCustomExam] = useState("");

  const groupedCatalog = useMemo(() => {
    const groups = new Map<string, LabExamCatalogRow[]>();
    for (const entry of catalog) {
      const key = entry.category || "Autres";
      const list = groups.get(key) ?? [];
      list.push(entry);
      groups.set(key, list);
    }
    return [...groups.entries()];
  }, [catalog]);

  function toggleExam(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  }

  function addCustomExam() {
    const name = customExam.trim();
    if (!name) return;
    if (selectedIds.length + otherExams.length >= 30) return;
    if (otherExams.some((entry) => entry.toLowerCase() === name.toLowerCase())) {
      setCustomExam("");
      return;
    }
    setOtherExams((current) => [...current, name]);
    setCustomExam("");
  }

  function removeCustomExam(name: string) {
    setOtherExams((current) => current.filter((entry) => entry !== name));
  }

  const selectedEntries = catalog.filter((entry) => selectedIds.includes(entry.id));
  const totalExams = selectedEntries.length + otherExams.length;

  const payload = JSON.stringify({
    patientId,
    priority,
    clinicalNotes,
    sampleInstructions: "",
    exams: [
      ...selectedEntries.map((entry) => ({
        name: entry.name.slice(0, 200),
        notes: catalogNotes(entry),
      })),
      ...otherExams.map((name) => ({ name, notes: "" })),
    ],
  });

  return (
    <form action={createDirectLabRequestFormAction} className="grid gap-6">
      <input type="hidden" name="payload" value={payload} />
      <input type="hidden" name="redirectTo" value={redirectTo} />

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

      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <div className="grid gap-2">
          <Label htmlFor="labPriority">Priorité</Label>
          <select
            id="labPriority"
            value={priority}
            onChange={(event) => setPriority(event.target.value as LabRequestPriority)}
            className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
          >
            <option value="normal">Normale</option>
            <option value="urgent">Urgente</option>
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="labClinicalNotes">Renseignements cliniques (facultatif)</Label>
          <Textarea
            id="labClinicalNotes"
            value={clinicalNotes}
            onChange={(event) => setClinicalNotes(event.target.value)}
            rows={2}
            maxLength={4000}
            placeholder="Contexte clinique utile à l'interprétation"
          />
        </div>
      </div>

      <div className="grid gap-3">
        <div className="grid gap-0.5">
          <p className="text-sm font-medium">Analyses à demander</p>
          <p className="text-muted-foreground text-xs">
            Cochez les examens dans la liste, puis ajoutez éventuellement un examen libre.
          </p>
        </div>

        {catalog.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Aucun examen au catalogue. Ajoutez un examen libre ci-dessous.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {groupedCatalog.map(([category, entries]) => (
              <div key={category} className="grid gap-2 rounded-lg border p-3">
                <p className="text-xs font-semibold tracking-wide uppercase">{category}</p>
                <div className="grid gap-1.5">
                  {entries.map((entry) => {
                    const checked = selectedIds.includes(entry.id);
                    return (
                      <label
                        key={entry.id}
                        className="flex cursor-pointer items-start gap-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleExam(entry.id)}
                          disabled={
                            !checked && selectedIds.length + otherExams.length >= 30
                          }
                          className="accent-primary mt-0.5 size-4"
                        />
                        <span className="grid gap-0.5">
                          <span>{entry.name}</span>
                          {entry.sample_type ? (
                            <span className="text-muted-foreground text-xs">
                              {entry.sample_type}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="customExam">Autre examen (facultatif)</Label>
        <div className="flex gap-2">
          <Input
            id="customExam"
            value={customExam}
            onChange={(event) => setCustomExam(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCustomExam();
              }
            }}
            maxLength={200}
            placeholder="Ex. : Bilan pré-opératoire"
          />
          <Button
            type="button"
            variant="outline"
            onClick={addCustomExam}
            disabled={!customExam.trim() || totalExams >= 30}
          >
            <Plus className="size-4" />
            Ajouter
          </Button>
        </div>
        {otherExams.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {otherExams.map((name) => (
              <li
                key={name}
                className="bg-muted flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
              >
                {name}
                <button
                  type="button"
                  onClick={() => removeCustomExam(name)}
                  aria-label={`Retirer ${name}`}
                  className="hover:text-destructive"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex justify-end">
        <SubmitButton
          disabled={!patientId || totalExams === 0}
          pendingLabel="Création en cours..."
        >
          <Send className="size-4" />
          Créer la demande et imprimer
        </SubmitButton>
      </div>
    </form>
  );
}
