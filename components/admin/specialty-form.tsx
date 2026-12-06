import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createSpecialtyFormAction, updateSpecialtyFormAction } from "@/lib/actions/admin-catalog";
import type { MedicalSpecialtyRow } from "@/types/database";

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function SpecialtyForm({
  specialty,
  redirectTo,
  submitLabel,
  error,
}: {
  specialty?: MedicalSpecialtyRow;
  redirectTo: string;
  submitLabel: string;
  error?: string;
}) {
  const action = specialty ? updateSpecialtyFormAction : createSpecialtyFormAction;

  return (
    <form action={action} className="grid gap-4">
      {specialty ? <input type="hidden" name="specialtyId" value={specialty.id} /> : null}
      <input type="hidden" name="redirectTo" value={redirectTo} />

      {error ? <FormAlert variant="error" message={error} /> : null}

      <div className="grid gap-2">
        <Label htmlFor="name">Nom de la spécialité</Label>
        <Input
          id="name"
          name="name"
          required
          maxLength={100}
          defaultValue={specialty?.name ?? ""}
          placeholder="Ex. : Cardiologie"
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="slug">Identifiant URL</Label>
        <Input
          id="slug"
          name="slug"
          maxLength={80}
          defaultValue={specialty?.slug ?? ""}
          placeholder="Généré automatiquement depuis le nom"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="icon">Icône (optionnel)</Label>
          <Input
            id="icon"
            name="icon"
            maxLength={50}
            defaultValue={specialty?.icon ?? ""}
            placeholder="heart-pulse"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="sortOrder">Ordre d&apos;affichage</Label>
          <Input
            id="sortOrder"
            name="sortOrder"
            type="number"
            min={0}
            max={9999}
            required
            defaultValue={specialty?.sort_order ?? 0}
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="isActive">Statut</Label>
        <select
          id="isActive"
          name="isActive"
          defaultValue={specialty?.is_active === false ? "false" : "true"}
          className={SELECT_CLASS}
        >
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          name="description"
          rows={4}
          maxLength={800}
          defaultValue={specialty?.description ?? ""}
        />
      </div>

      <div>
        <Button type="submit" size="sm">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
