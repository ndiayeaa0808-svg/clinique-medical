"use client";

import { useMemo, useState } from "react";
import { Plus, Save, Send, Trash2 } from "lucide-react";
import { useFormStatus } from "react-dom";

import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  saveLabRequestDraftFormAction,
  submitLabRequestFormAction,
} from "@/lib/actions/prescriptions";
import type { LabExamCatalogRow, LabRequestPriority } from "@/types/database";

export type LabExamDraft = {
  name: string;
  notes: string;
};

function SubmitButtons() {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="submit"
        variant="outline"
        formAction={saveLabRequestDraftFormAction}
        data-offline-op="save_lab_request_draft"
        disabled={pending}
      >
        <Save className="size-4" />
        {pending ? "Enregistrement…" : "Enregistrer le brouillon"}
      </Button>
      <Button
        type="submit"
        formAction={submitLabRequestFormAction}
        disabled={pending}
      >
        <Send className="size-4" />
        Transmettre la demande
      </Button>
    </div>
  );
}

export function LabRequestEditor({
  consultationId,
  requestId,
  initialPriority = "normal",
  initialClinicalNotes = "",
  initialSampleInstructions = "",
  initialExams,
  catalog,
  redirectTo,
}: {
  consultationId: string;
  requestId?: string | null;
  initialPriority?: LabRequestPriority;
  initialClinicalNotes?: string | null;
  initialSampleInstructions?: string | null;
  initialExams?: LabExamDraft[];
  catalog: LabExamCatalogRow[];
  redirectTo: string;
}) {
  const [priority, setPriority] = useState<LabRequestPriority>(initialPriority);
  const [clinicalNotes, setClinicalNotes] = useState(initialClinicalNotes ?? "");
  const [sampleInstructions, setSampleInstructions] = useState(
    initialSampleInstructions ?? "",
  );
  const [exams, setExams] = useState<LabExamDraft[]>(
    initialExams && initialExams.length > 0 ? initialExams : [{ name: "", notes: "" }],
  );
  const [catalogChoice, setCatalogChoice] = useState("");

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

  function updateExam(index: number, patch: Partial<LabExamDraft>) {
    setExams((current) =>
      current.map((exam, examIndex) => (examIndex === index ? { ...exam, ...patch } : exam)),
    );
  }

  function addExam() {
    if (exams.length >= 30) return;
    setExams((current) => [...current, { name: "", notes: "" }]);
  }

  function addFromCatalog(catalogId: string) {
    setCatalogChoice("");
    if (!catalogId || exams.length >= 30) return;
    const selected = catalog.find((entry) => entry.id === catalogId);
    if (!selected) return;
    const fromCatalogNotes = selected.preparation
      ? `${selected.sample_type ? `Prélèvement : ${selected.sample_type}. ` : ""}Préparation : ${selected.preparation}`
      : "";
    setExams((current) => {
      const emptyIndex = current.findIndex((exam) => !exam.name.trim() && !exam.notes.trim());
      if (emptyIndex >= 0) {
        return current.map((exam, index) =>
          index === emptyIndex
            ? { name: selected.name, notes: fromCatalogNotes }
            : exam,
        );
      }
      return [...current, { name: selected.name, notes: fromCatalogNotes }];
    });
  }

  function removeExam(index: number) {
    setExams((current) =>
      current.length <= 1 ? current : current.filter((_, examIndex) => examIndex !== index),
    );
  }

  const payload = JSON.stringify({
    requestId: requestId ?? "",
    consultationId,
    priority,
    clinicalNotes,
    sampleInstructions,
    exams,
  });

  return (
      <OfflineForm operation="submit_lab_request" className="grid gap-4">
      <input type="hidden" name="payload" value={payload} />
      <input type="hidden" name="redirectTo" value={redirectTo} />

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
          <Label htmlFor="clinicalNotes">Renseignements cliniques</Label>
          <Textarea
            id="clinicalNotes"
            value={clinicalNotes}
            onChange={(event) => setClinicalNotes(event.target.value)}
            rows={2}
            maxLength={4000}
            placeholder="Contexte clinique utile à l'interprétation (optionnel)"
          />
        </div>
      </div>

      <div className="grid gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Examens demandés</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addExam}
            disabled={exams.length >= 30}
          >
            <Plus className="size-4" />
            Ajouter une ligne
          </Button>
        </div>
        {catalog.length > 0 ? (
          <div className="grid gap-2 sm:max-w-md">
            <Label htmlFor="labCatalogChoice" className="text-xs">
              Ajouter depuis le catalogue (optionnel)
            </Label>
            <select
              id="labCatalogChoice"
              value={catalogChoice}
              onChange={(event) => addFromCatalog(event.target.value)}
              className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
            >
              <option value="">Choisir un examen…</option>
              {groupedCatalog.map(([category, entries]) => (
                <optgroup key={category} label={category}>
                  {entries.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                      {entry.sample_type ? ` — ${entry.sample_type}` : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="text-muted-foreground text-xs">
              Le type de prélèvement et la préparation du catalogue sont recopiés dans les
              précisions, à ajuster si besoin.
            </p>
          </div>
        ) : null}
      </div>

      <div className="grid gap-3">
        {exams.map((exam, index) => (
          <div key={index} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_auto]">
            <div className="grid gap-1">
              <Label htmlFor={`examName-${index}`} className="text-xs">
                Examen {index + 1} *
              </Label>
              <Input
                id={`examName-${index}`}
                value={exam.name}
                onChange={(event) => updateExam(index, { name: event.target.value })}
                maxLength={200}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`examNotes-${index}`} className="text-xs">
                Précisions
              </Label>
              <Input
                id={`examNotes-${index}`}
                value={exam.notes}
                onChange={(event) => updateExam(index, { notes: event.target.value })}
                maxLength={300}
                placeholder="Ex. : à jeun"
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeExam(index)}
                disabled={exams.length <= 1}
                aria-label={`Supprimer l'examen ${index + 1}`}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="sampleInstructions">Instructions de prélèvement</Label>
        <Textarea
          id="sampleInstructions"
          value={sampleInstructions}
          onChange={(event) => setSampleInstructions(event.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Consignes de prélèvement ou de préparation (optionnel)"
        />
      </div>

      <p className="text-muted-foreground text-xs">
        Le brouillon peut rester incomplet. La transmission exige au moins un examen nommé.
      </p>

        <SubmitButtons />
      </OfflineForm>
  );
}
