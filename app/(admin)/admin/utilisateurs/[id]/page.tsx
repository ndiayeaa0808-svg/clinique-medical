import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays,
  ChevronLeft,
  Mail,
  Phone,
  Stethoscope,
  UserRound,
  Users,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { UserAccountStatusBadge } from "@/components/admin/user-badges";
import { UserAccountStatusForm } from "@/components/admin/user-account-status";
import { UserPermissionsEditor } from "@/components/admin/user-permissions-editor";
import { UserResetPassword } from "@/components/admin/user-reset-password";
import { UserRoleEditor } from "@/components/admin/user-role-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getAdminUserDetail } from "@/lib/services/admin-users";
import { formatDate, formatDateTime, initials } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Compte utilisateur",
};

type SearchParams = {
  erreur?: string;
  maj?: string;
  compte?: string;
  statut?: string;
  perm?: string;
};

export default async function AdminUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { profile: currentProfile } = await requirePermission("users.view");
  const { id } = await params;
  const query = await searchParams;
  const detail = await getAdminUserDetail(id);

  if (!detail) {
    notFound();
  }

  const { profile, roles, doctor, receptionist, patient, permissions } = detail;
  const isSelf = profile.id === currentProfile.id;
  const redirectTo = `/admin/utilisateurs/${profile.id}`;
  const fullName = `${profile.first_name} ${profile.last_name}`.trim() || profile.email;
  const activeRoles = roles.filter((role) => role.is_active).map((role) => role.role);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/utilisateurs">
            <ChevronLeft className="size-4" />
            Utilisateurs
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
              {initials(profile.first_name, profile.last_name) || <UserRound className="size-5" />}
            </span>
            <div className="grid gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{fullName}</h1>
                <UserAccountStatusBadge status={profile.status} />
                {profile.must_change_password ? (
                  <span className="border-amber-500/30 bg-amber-500/10 rounded-full border px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                    Mot de passe à changer
                  </span>
                ) : null}
                {isSelf ? (
                  <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                    Vous
                  </span>
                ) : null}
              </div>
              <p className="text-muted-foreground text-sm">{profile.email}</p>
            </div>
          </div>
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="Le rôle de l'utilisateur a été mis à jour." />
      ) : null}
      {query.compte ? (
        <FormAlert variant="success" message="Le statut du compte a été mis à jour." />
      ) : null}
      {query.statut ? (
        <FormAlert variant="success" message="Le statut du compte a été mis à jour." />
      ) : null}
      {query.perm ? (
        <FormAlert variant="success" message="La permission a été mise à jour." />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Coordonnées</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div className="flex items-center gap-2">
                <Mail className="text-muted-foreground size-4" />
                <span className="truncate">{profile.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="text-muted-foreground size-4" />
                <span>{profile.phone ? profile.phone : "Téléphone non renseigné"}</span>
              </div>
              <div className="flex items-center gap-2">
                <CalendarDays className="text-muted-foreground size-4" />
                <span>Compte créé le {formatDate(profile.created_at)}</span>
              </div>
              <div className="text-muted-foreground text-xs">
                Dernière connexion :{" "}
                {profile.last_login_at ? formatDateTime(profile.last_login_at) : "jamais"}
              </div>
              <div className="text-muted-foreground text-xs">
                Dernière activité :{" "}
                {profile.last_seen_at ? formatDateTime(profile.last_seen_at) : "inconnue"}
              </div>
              {profile.status_reason ? (
                <div className="text-muted-foreground text-xs">Motif : {profile.status_reason}</div>
              ) : null}
              <div className="text-muted-foreground border-t pt-3 text-xs">
                Dernière mise à jour le {formatDate(profile.updated_at)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Statut du compte</CardTitle>
              <CardDescription>
                Un compte non actif perd immédiatement l&apos;accès à l&apos;application.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <UserAccountStatusForm
                userId={profile.id}
                status={profile.status}
                blockedUntil={profile.blocked_until}
                statusReason={profile.status_reason}
                redirectTo={redirectTo}
                disabled={isSelf}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Mot de passe</CardTitle>
              <CardDescription>
                Génère un mot de passe provisoire à communiquer au collaborateur.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isSelf ? (
                <p className="text-muted-foreground text-sm">
                  Utilisez « Mot de passe oublié » pour votre propre compte.
                </p>
              ) : (
                <UserResetPassword userId={profile.id} />
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rôles</CardTitle>
            <CardDescription>
              {isSelf
                ? "Par sécurité, vous ne pouvez pas modifier vos propres rôles."
                : "Attribuez ou retirez les rôles. Les effets sont contrôlés en base."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UserRoleEditor
              userId={profile.id}
              roles={roles}
              redirectTo={redirectTo}
              disabled={isSelf}
              disabledReason="Non modifiable depuis votre propre compte."
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Permissions</CardTitle>
          <CardDescription>
            Droits hérités des rôles et dérogations individuelles. Les modifications sont auditées.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UserPermissionsEditor
            userId={profile.id}
            state={permissions}
            redirectTo={redirectTo}
            disabled={isSelf}
            disabledReason="Vous ne pouvez pas modifier vos propres permissions."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dossiers liés</CardTitle>
          <CardDescription>Enregistrements professionnels associés à ce compte.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 sm:grid-cols-2">
            <li className="bg-muted/40 flex items-start gap-3 rounded-lg border p-3">
              <Stethoscope className="text-muted-foreground mt-0.5 size-4" />
              <div className="grid gap-0.5 text-sm">
                <span className="font-medium">Médecin</span>
                <span className="text-muted-foreground text-xs">
                  {doctor
                    ? `${doctor.doctor_number} · ${doctor.is_active ? "actif" : "inactif"}`
                    : activeRoles.includes("doctor")
                      ? "Rôle actif sans fiche médecin : créez la fiche dans le module Médecins."
                      : "Aucune fiche médecin."}
                </span>
              </div>
            </li>
            <li className="bg-muted/40 flex items-start gap-3 rounded-lg border p-3">
              <Users className="text-muted-foreground mt-0.5 size-4" />
              <div className="grid gap-0.5 text-sm">
                <span className="font-medium">Réception</span>
                <span className="text-muted-foreground text-xs">
                  {receptionist
                    ? `${receptionist.employee_number ?? "Sans matricule"} · ${
                        receptionist.is_active ? "actif" : "inactif"
                      }`
                    : activeRoles.includes("receptionist")
                      ? "Rôle actif sans fiche réception : créez la fiche dans le module dédié."
                      : "Aucune fiche réception."}
                </span>
              </div>
            </li>
            <li className="bg-muted/40 flex items-start gap-3 rounded-lg border p-3 sm:col-span-2">
              <UserRound className="text-muted-foreground mt-0.5 size-4" />
              <div className="grid gap-0.5 text-sm">
                <span className="font-medium">Patient</span>
                <span className="text-muted-foreground text-xs">
                  {patient
                    ? `${patient.patient_number} · ${patient.first_name} ${patient.last_name}`
                    : activeRoles.includes("patient")
                      ? "Le dossier patient sera créé automatiquement à la prochaine synchronisation du rôle."
                      : "Aucun dossier patient lié."}
                </span>
              </div>
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
