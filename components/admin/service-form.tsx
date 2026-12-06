import { CloudinaryUpload } from "@/components/admin/cloudinary-upload";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createServiceFormAction, updateServiceFormAction } from "@/lib/actions/admin-catalog";
import type { ServiceRow } from "@/types/database";

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function ServiceForm({
  service,
  specialties,
  redirectTo,
  submitLabel,
  error,
}: {
  service?: ServiceRow;
  specialties: { id: string; name: string; is_active: boolean }[];
  redirectTo: string;
  submitLabel: string;
  error?: string;
}) {
  const action = service ? updateServiceFormAction : createServiceFormAction;

  return (
    <form action={action} className="grid gap-4">
      {service ? <input type="hidden" name="serviceId" value={service.id} /> : null}
      <input type="hidden" name="redirectTo" value={redirectTo} />

      {error ? <FormAlert variant="error" message={error} /> : null}

      <div className="grid gap-2">
        <Label htmlFor="name">Nom du service</Label>
        <Input
          id="name"
          name="name"
          required
          maxLength={120}
          defaultValue={service?.name ?? ""}
          placeholder="Ex. : Consultation cardiologique"
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="slug">Identifiant URL</Label>
        <Input
          id="slug"
          name="slug"
          maxLength={80}
          defaultValue={service?.slug ?? ""}
          placeholder="Généré automatiquement depuis le nom"
        />
        <p className="text-muted-foreground text-xs">
          Utilisé dans l&apos;adresse publique `/services/…`. Laissez vide pour le générer.
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="specialtyId">Spécialité</Label>
        <select
          id="specialtyId"
          name="specialtyId"
          defaultValue={service?.specialty_id ?? ""}
          className={SELECT_CLASS}
        >
          <option value="">Aucune spécialité</option>
          {specialties.map((specialty) => (
            <option key={specialty.id} value={specialty.id}>
              {specialty.name}
              {specialty.is_active ? "" : " (inactive)"}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="priceXof">Tarif (FCFA)</Label>
          <Input
            id="priceXof"
            name="priceXof"
            type="number"
            min={0}
            max={100000000}
            step={500}
            required
            defaultValue={service?.price_xof ?? 0}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="durationMinutes">Durée (min)</Label>
          <Input
            id="durationMinutes"
            name="durationMinutes"
            type="number"
            min={5}
            max={480}
            step={5}
            required
            defaultValue={service?.duration_minutes ?? 30}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="sortOrder">Ordre d&apos;affichage</Label>
          <Input
            id="sortOrder"
            name="sortOrder"
            type="number"
            min={0}
            max={9999}
            required
            defaultValue={service?.sort_order ?? 0}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="isActive">Statut</Label>
          <select
            id="isActive"
            name="isActive"
            defaultValue={service?.is_active === false ? "false" : "true"}
            className={SELECT_CLASS}
          >
            <option value="true">Actif</option>
            <option value="false">Inactif</option>
          </select>
        </div>
      </div>

      <CloudinaryUpload
        name="imageUrl"
        label="Image (optionnel)"
        defaultValue={service?.image_url ?? ""}
      />

      <div className="grid gap-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          name="description"
          rows={4}
          maxLength={1000}
          defaultValue={service?.description ?? ""}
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
