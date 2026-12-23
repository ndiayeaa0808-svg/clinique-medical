import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, UserPlus } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { OfflineForm } from "@/components/shared/offline-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Nouveau patient",
};

type SearchParams = { erreur?: string };

const SEX_OPTIONS = [
  { value: "unknown", label: "Non renseigné" },
  { value: "F", label: "Féminin" },
  { value: "M", label: "Masculin" },
  { value: "other", label: "Autre" },
];

export default async function NewReceptionPatientPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("patients.create");
  const query = await searchParams;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/reception/patients">
            <ChevronLeft className="size-4" />
            Patients
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">Nouveau patient</h1>
        <p className="text-muted-foreground text-sm">
          Créez un dossier pour un patient sans compte en ligne.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identité</CardTitle>
          <CardDescription>
            Le numéro de dossier est généré automatiquement. Un téléphone ou un email est requis.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OfflineForm
            operation="create_patient"
            label="Création du dossier patient"
            className="grid gap-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="firstName">Prénom *</Label>
                <Input
                  id="firstName"
                  name="firstName"
                  required
                  autoFocus
                  autoComplete="given-name"
                  maxLength={80}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="lastName">Nom *</Label>
                <Input
                  id="lastName"
                  name="lastName"
                  required
                  autoComplete="family-name"
                  maxLength={80}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="dateOfBirth">Date de naissance</Label>
                <Input id="dateOfBirth" name="dateOfBirth" type="date" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="sex">Sexe</Label>
                <select
                  id="sex"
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
              <div className="grid gap-2">
                <Label htmlFor="phone">Téléphone</Label>
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={30}
                  placeholder="77 000 00 00"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={180}
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="address">Adresse</Label>
              <Input id="address" name="address" maxLength={300} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="patientType">Type de patient</Label>
                <select
                  id="patientType"
                  name="patientType"
                  defaultValue="permanent"
                  className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                >
                  <option value="permanent">Patient permanent (dossier conservé)</option>
                  <option value="occasional">Patient de passage</option>
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="emergencyContactName">Contact d&apos;urgence</Label>
                <Input
                  id="emergencyContactName"
                  name="emergencyContactName"
                  maxLength={120}
                  placeholder="Nom du contact"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="emergencyContactPhone">Téléphone du contact</Label>
                <Input
                  id="emergencyContactPhone"
                  name="emergencyContactPhone"
                  type="tel"
                  maxLength={30}
                  placeholder="77 000 00 00"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="additionalInfo">Informations complémentaires</Label>
              <Textarea
                id="additionalInfo"
                name="additionalInfo"
                rows={3}
                maxLength={1000}
                placeholder="Allergies connues, antécédents, précisions administratives…"
              />
            </div>

            <div>
              <SubmitButton pendingLabel="Création du dossier…">
                <UserPlus className="size-4" />
                Créer le dossier
              </SubmitButton>
            </div>
          </OfflineForm>
        </CardContent>
      </Card>
    </div>
  );
}
