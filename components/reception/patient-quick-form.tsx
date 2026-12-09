import { UserPlus } from "lucide-react";

import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPatientFormAction } from "@/lib/actions/reception";

const SEX_OPTIONS = [
  { value: "unknown", label: "Non renseigné" },
  { value: "F", label: "Féminin" },
  { value: "M", label: "Masculin" },
  { value: "other", label: "Autre" },
];

export function PatientQuickForm() {
  return (
    <form action={createPatientFormAction} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="quick-firstName">Prénom *</Label>
          <Input
            id="quick-firstName"
            name="firstName"
            required
            autoComplete="given-name"
            maxLength={80}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="quick-lastName">Nom *</Label>
          <Input
            id="quick-lastName"
            name="lastName"
            required
            autoComplete="family-name"
            maxLength={80}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="quick-phone">Téléphone *</Label>
          <Input
            id="quick-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={30}
            placeholder="77 000 00 00"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="quick-email">Email</Label>
          <Input
            id="quick-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={180}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="quick-dateOfBirth">Date de naissance</Label>
          <Input id="quick-dateOfBirth" name="dateOfBirth" type="date" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="quick-sex">Sexe</Label>
          <select
            id="quick-sex"
            name="sex"
            defaultValue="unknown"
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
          >
            {SEX_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <input type="hidden" name="patientType" value="permanent" />
      <input type="hidden" name="redirectMode" value="guichet" />

      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton pendingLabel="Création du dossier…">
          <UserPlus className="size-4" />
          Créer le dossier
        </SubmitButton>
        <p className="text-muted-foreground text-xs">
          Le patient existant est détecté automatiquement : aucun doublon ne sera créé.
        </p>
      </div>
    </form>
  );
}
