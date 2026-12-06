import { CloudinaryUpload } from "@/components/admin/cloudinary-upload";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateClinicSettingsFormAction } from "@/lib/actions/admin-settings";
import type { ClinicSettingsRow } from "@/types/database";

export function ClinicSettingsForm({
  settings,
  error,
}: {
  settings: ClinicSettingsRow | null;
  error?: string;
}) {
  return (
    <form action={updateClinicSettingsFormAction} className="grid gap-4">
      {settings ? <input type="hidden" name="clinicId" value={settings.id} /> : null}

      {error ? <FormAlert variant="error" message={error} /> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="name">Nom de la clinique</Label>
          <Input
            id="name"
            name="name"
            required
            maxLength={120}
            defaultValue={settings?.name ?? ""}
            placeholder="Clinique Exemple"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="legalName">Raison sociale (optionnel)</Label>
          <Input
            id="legalName"
            name="legalName"
            maxLength={160}
            defaultValue={settings?.legal_name ?? ""}
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="address">Adresse</Label>
        <Input
          id="address"
          name="address"
          maxLength={200}
          defaultValue={settings?.address ?? ""}
          placeholder="Rue, quartier, ville"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="city">Ville</Label>
          <Input
            id="city"
            name="city"
            required
            maxLength={80}
            defaultValue={settings?.city ?? "Dakar"}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="country">Pays</Label>
          <Input
            id="country"
            name="country"
            required
            maxLength={80}
            defaultValue={settings?.country ?? "SN"}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="phone">Téléphone</Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            maxLength={30}
            defaultValue={settings?.phone ?? ""}
            placeholder="+221 33 000 00 00"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="email">Email public</Label>
          <Input
            id="email"
            name="email"
            type="email"
            maxLength={160}
            defaultValue={settings?.email ?? ""}
            placeholder="contact@clinique.sn"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="timezone">Fuseau horaire</Label>
          <Input
            id="timezone"
            name="timezone"
            required
            maxLength={60}
            defaultValue={settings?.timezone ?? "Africa/Dakar"}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="currency">Devise (ISO)</Label>
          <Input
            id="currency"
            name="currency"
            required
            minLength={3}
            maxLength={3}
            defaultValue={settings?.currency ?? "XOF"}
            placeholder="XOF"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <CloudinaryUpload
          name="logoUrl"
          label="Logo (optionnel)"
          defaultValue={settings?.logo_url ?? ""}
        />
        <div className="grid gap-2">
          <Label htmlFor="primaryColor">Couleur principale (optionnel)</Label>
          <Input
            id="primaryColor"
            name="primaryColor"
            maxLength={7}
            defaultValue={settings?.primary_color ?? ""}
            placeholder="#0F766E"
          />
        </div>
      </div>

      <div>
        <Button type="submit" size="sm">
          Enregistrer les paramètres
        </Button>
      </div>
    </form>
  );
}
