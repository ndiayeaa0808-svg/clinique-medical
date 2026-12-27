import type { Metadata } from "next";
import { Pill, Plus } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { OfflineForm } from "@/components/shared/offline-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/session";
import {
  getAdminLabExamCatalog,
  getAdminMedicationCatalog,
} from "@/lib/services/medical-catalog";

export const metadata: Metadata = {
  title: "Catalogues médicaux",
};

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = { erreur?: string; cree?: string; maj?: string };

function MedicationFields({
  medication,
}: {
  medication?: {
    id: string;
    name: string;
    dosage: string | null;
    form: string | null;
    presentation: string | null;
    route: string | null;
    notes: string | null;
    sort_order: number;
    is_active: boolean;
  };
}) {
  return (
    <>
      {medication ? <input type="hidden" name="medicationId" value={medication.id} /> : null}
      <div className="grid gap-2">
        <Label htmlFor={`med-name-${medication?.id ?? "new"}`}>Dénomination *</Label>
        <Input
          id={`med-name-${medication?.id ?? "new"}`}
          name="name"
          defaultValue={medication?.name ?? ""}
          maxLength={200}
          required
          placeholder="Ex. : Paracétamol"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`med-dosage-${medication?.id ?? "new"}`}>Dosage / concentration</Label>
        <Input
          id={`med-dosage-${medication?.id ?? "new"}`}
          name="dosage"
          defaultValue={medication?.dosage ?? ""}
          maxLength={100}
          placeholder="Ex. : 500 mg"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`med-form-${medication?.id ?? "new"}`}>Forme</Label>
        <Input
          id={`med-form-${medication?.id ?? "new"}`}
          name="form"
          defaultValue={medication?.form ?? ""}
          maxLength={100}
          placeholder="Ex. : Comprimé"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`med-route-${medication?.id ?? "new"}`}>Voie</Label>
        <Input
          id={`med-route-${medication?.id ?? "new"}`}
          name="route"
          defaultValue={medication?.route ?? ""}
          maxLength={100}
          placeholder="Ex. : Orale"
        />
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor={`med-presentation-${medication?.id ?? "new"}`}>Présentation</Label>
        <Input
          id={`med-presentation-${medication?.id ?? "new"}`}
          name="presentation"
          defaultValue={medication?.presentation ?? ""}
          maxLength={200}
          placeholder="Ex. : Boîte de 20 comprimés"
        />
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor={`med-notes-${medication?.id ?? "new"}`}>Notes (information, sans posologie)</Label>
        <Textarea
          id={`med-notes-${medication?.id ?? "new"}`}
          name="notes"
          rows={2}
          defaultValue={medication?.notes ?? ""}
          maxLength={500}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`med-order-${medication?.id ?? "new"}`}>Ordre d&apos;affichage</Label>
        <Input
          id={`med-order-${medication?.id ?? "new"}`}
          name="sortOrder"
          type="number"
          min={0}
          max={9999}
          defaultValue={medication?.sort_order ?? 0}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`med-active-${medication?.id ?? "new"}`}>Statut</Label>
        <select
          id={`med-active-${medication?.id ?? "new"}`}
          name="isActive"
          defaultValue={medication ? String(medication.is_active) : "true"}
          className={SELECT_CLASS}
        >
          <option value="true">Actif</option>
          <option value="false">Inactif</option>
        </select>
      </div>
    </>
  );
}

function LabExamFields({
  exam,
}: {
  exam?: {
    id: string;
    category: string;
    name: string;
    sample_type: string | null;
    preparation: string | null;
    sort_order: number;
    is_active: boolean;
  };
}) {
  return (
    <>
      {exam ? <input type="hidden" name="examId" value={exam.id} /> : null}
      <div className="grid gap-2">
        <Label htmlFor={`exam-category-${exam?.id ?? "new"}`}>Catégorie *</Label>
        <Input
          id={`exam-category-${exam?.id ?? "new"}`}
          name="category"
          defaultValue={exam?.category ?? "Général"}
          maxLength={100}
          required
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`exam-name-${exam?.id ?? "new"}`}>Examen *</Label>
        <Input
          id={`exam-name-${exam?.id ?? "new"}`}
          name="name"
          defaultValue={exam?.name ?? ""}
          maxLength={200}
          required
          placeholder="Ex. : Glycémie à jeun"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`exam-sample-${exam?.id ?? "new"}`}>Type de prélèvement</Label>
        <Input
          id={`exam-sample-${exam?.id ?? "new"}`}
          name="sampleType"
          defaultValue={exam?.sample_type ?? ""}
          maxLength={100}
          placeholder="Ex. : Sang"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`exam-order-${exam?.id ?? "new"}`}>Ordre d&apos;affichage</Label>
        <Input
          id={`exam-order-${exam?.id ?? "new"}`}
          name="sortOrder"
          type="number"
          min={0}
          max={9999}
          defaultValue={exam?.sort_order ?? 0}
        />
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor={`exam-prep-${exam?.id ?? "new"}`}>Préparation du patient</Label>
        <Textarea
          id={`exam-prep-${exam?.id ?? "new"}`}
          name="preparation"
          rows={2}
          defaultValue={exam?.preparation ?? ""}
          maxLength={300}
          placeholder="Ex. : À jeun depuis 8 heures"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`exam-active-${exam?.id ?? "new"}`}>Statut</Label>
        <select
          id={`exam-active-${exam?.id ?? "new"}`}
          name="isActive"
          defaultValue={exam ? String(exam.is_active) : "true"}
          className={SELECT_CLASS}
        >
          <option value="true">Actif</option>
          <option value="false">Inactif</option>
        </select>
      </div>
    </>
  );
}

export default async function AdminMedicalCatalogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("catalog.view");
  const query = await searchParams;
  const [medications, exams] = await Promise.all([
    getAdminMedicationCatalog(),
    getAdminLabExamCatalog(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Pill className="text-primary size-5" />
          Catalogues médicaux
        </h1>
        <p className="text-muted-foreground text-sm">
          Aident les médecins à saisir rapidement médicaments et examens. Les catalogues ne
          contiennent aucune posologie ni interprétation prédéfinie.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.cree ? <FormAlert variant="success" message="L'élément a été ajouté au catalogue." /> : null}
      {query.maj ? <FormAlert variant="success" message="L'élément a été mis à jour." /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Catalogue des médicaments</CardTitle>
          <CardDescription>
            {medications.length} référence{medications.length > 1 ? "s" : ""}. Dénomination,
            dosage/concentration, forme, voie et présentation uniquement.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <details className="rounded-lg border p-3" open={medications.length === 0}>
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <Plus className="size-4" />
              Ajouter un médicament
            </summary>
            <OfflineForm
              operation="save_medication_catalog"
              className="mt-3 grid gap-3 sm:grid-cols-2"
            >
              <MedicationFields />
              <div className="sm:col-span-2">
                <SubmitButton size="sm" pendingLabel="Enregistrement…">
                  Ajouter au catalogue
                </SubmitButton>
              </div>
            </OfflineForm>
          </details>

          <div className="grid gap-2">
            {medications.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun médicament au catalogue.</p>
            ) : (
              medications.map((medication) => (
                <details key={medication.id} className="rounded-lg border p-3">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-medium">
                      {[medication.name, medication.dosage, medication.form]
                        .filter(Boolean)
                        .join(" — ")}
                    </span>
                    <span className="flex items-center gap-2">
                      {medication.route ? (
                        <span className="text-muted-foreground text-xs">{medication.route}</span>
                      ) : null}
                      <Badge variant={medication.is_active ? "default" : "secondary"}>
                        {medication.is_active ? "Actif" : "Inactif"}
                      </Badge>
                    </span>
                  </summary>
                  <OfflineForm
                    operation="save_medication_catalog"
                    className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2"
                  >
                    <MedicationFields medication={medication} />
                    <div className="sm:col-span-2">
                      <Button type="submit" size="sm" variant="outline">
                        Enregistrer les modifications
                      </Button>
                    </div>
                  </OfflineForm>
                </details>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Catalogue des examens</CardTitle>
          <CardDescription>
            {exams.length} examen{exams.length > 1 ? "s" : ""}. Catégorie, type de prélèvement et
            préparation éventuelle, sans interprétation.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <details className="rounded-lg border p-3" open={exams.length === 0}>
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <Plus className="size-4" />
              Ajouter un examen
            </summary>
            <OfflineForm
              operation="save_lab_exam_catalog"
              className="mt-3 grid gap-3 sm:grid-cols-2"
            >
              <LabExamFields />
              <div className="sm:col-span-2">
                <SubmitButton size="sm" pendingLabel="Enregistrement…">
                  Ajouter au catalogue
                </SubmitButton>
              </div>
            </OfflineForm>
          </details>

          <div className="grid gap-2">
            {exams.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun examen au catalogue.</p>
            ) : (
              exams.map((exam) => (
                <details key={exam.id} className="rounded-lg border p-3">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-medium">
                      {exam.name}
                      <span className="text-muted-foreground ml-2 text-xs font-normal">
                        {exam.category}
                        {exam.sample_type ? ` · ${exam.sample_type}` : ""}
                      </span>
                    </span>
                    <Badge variant={exam.is_active ? "default" : "secondary"}>
                      {exam.is_active ? "Actif" : "Inactif"}
                    </Badge>
                  </summary>
                  <OfflineForm
                    operation="save_lab_exam_catalog"
                    className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2"
                  >
                    <LabExamFields exam={exam} />
                    <div className="sm:col-span-2">
                      <Button type="submit" size="sm" variant="outline">
                        Enregistrer les modifications
                      </Button>
                    </div>
                  </OfflineForm>
                </details>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
