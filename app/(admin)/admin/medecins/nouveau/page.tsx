import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, UserPlus } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/session";
import { getActiveSpecialties, getDoctorCandidates } from "@/lib/services/admin-doctors";

export const metadata: Metadata = {
  title: "Nouveau médecin",
};

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = { erreur?: string };

export default async function AdminNewDoctorPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("users.update");
  const query = await searchParams;
  const [candidates, specialties] = await Promise.all([
    getDoctorCandidates(),
    getActiveSpecialties(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/medecins">
            <ChevronLeft className="size-4" />
            Médecins
          </Link>
        </Button>
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <UserPlus className="text-primary size-5" />
            Nouveau médecin
          </h1>
          <p className="text-muted-foreground text-sm">
            Créez la fiche praticien d&apos;un compte ayant déjà le rôle médecin.
          </p>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      {candidates.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Aucun compte disponible</CardTitle>
            <CardDescription>
              Aucun compte actif ne possède le rôle médecin sans fiche associée.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <p className="text-muted-foreground">
              Attribuez d&apos;abord le rôle « Médecin » à un utilisateur, puis revenez créer sa
              fiche.
            </p>
            <div>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/utilisateurs">Gérer les utilisateurs</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Fiche praticien</CardTitle>
            <CardDescription>
              La spécialité détermine les prestations proposées automatiquement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OfflineForm operation="create_doctor" className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="profileId">Compte utilisateur</Label>
                <select
                  id="profileId"
                  name="profileId"
                  required
                  defaultValue=""
                  className={SELECT_CLASS}
                >
                  <option value="" disabled>
                    Sélectionnez un compte
                  </option>
                  {candidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {`${candidate.first_name} ${candidate.last_name}`.trim() || candidate.email}
                      {` — ${candidate.email}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="specialtyId">Spécialité principale</Label>
                <select
                  id="specialtyId"
                  name="specialtyId"
                  defaultValue=""
                  className={SELECT_CLASS}
                >
                  <option value="">Non définie</option>
                  {specialties.map((specialty) => (
                    <option key={specialty.id} value={specialty.id}>
                      {specialty.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="duration">Durée de consultation (min)</Label>
                <Input
                  id="duration"
                  name="duration"
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  defaultValue={30}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="bio">Présentation (optionnel)</Label>
                <Textarea id="bio" name="bio" rows={4} maxLength={2000} />
              </div>

              <div>
                <Button type="submit" size="sm">
                  <UserPlus className="size-4" />
                  Créer la fiche
                </Button>
              </div>
            </OfflineForm>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
