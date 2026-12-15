import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAuth } from "@/lib/auth/session";
import { PERMISSION_GROUPS, PERMISSION_LABELS } from "@/lib/permissions/catalog";
import { ROLE_DESCRIPTION, ROLE_HOME, ROLE_LABEL } from "@/lib/permissions/roles";
import { getClinicSettings } from "@/lib/services/public";
import { formatDate, formatDateTime, initials } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Mon profil",
};

const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  active: "Actif",
  disabled: "Désactivé",
  blocked: "Bloqué",
  suspended: "Suspendu",
};

export default async function ProfilePage() {
  const context = await requireAuth();
  const { profile, role, permissions } = context;
  const clinic = await getClinicSettings();

  const fullName = `${profile.first_name} ${profile.last_name}`.trim() || profile.email;
  const userInitials =
    initials(profile.first_name, profile.last_name) || profile.email.slice(0, 2).toUpperCase();

  const permissionGroups = PERMISSION_GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    permissions: group.permissions.filter((permission) => permissions.includes(permission)),
  })).filter((group) => group.permissions.length > 0);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={ROLE_HOME[role]}>
            <ArrowLeft className="size-4" />
            Retour au tableau de bord
          </Link>
        </Button>
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <UserRound className="text-primary size-5" />
            Mon profil
          </h1>
          <p className="text-muted-foreground text-sm">
            Informations de votre compte et droits d&apos;accès effectifs.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Identité</CardTitle>
            <CardDescription>Compte rattaché à {clinic.name}.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex items-center gap-3">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt=""
                  className="size-14 shrink-0 rounded-full border object-cover"
                />
              ) : (
                <span className="bg-primary/10 text-primary flex size-14 shrink-0 items-center justify-center rounded-full text-lg font-semibold">
                  {userInitials}
                </span>
              )}
              <div className="grid gap-0.5">
                <span className="text-base font-semibold">{fullName}</span>
                <span className="text-muted-foreground text-sm">{ROLE_LABEL[role]}</span>
                <span className="text-muted-foreground text-xs">
                  {ROLE_DESCRIPTION[role]}
                </span>
              </div>
            </div>

            <div className="grid gap-2 border-t pt-4 text-sm">
              <div className="flex items-center gap-2">
                <Mail className="text-muted-foreground size-4 shrink-0" />
                <span className="truncate">{profile.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="text-muted-foreground size-4 shrink-0" />
                <span>{profile.phone ? profile.phone : "Téléphone non renseigné"}</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="text-muted-foreground size-4 shrink-0" />
                <span>Compte {ACCOUNT_STATUS_LABEL[profile.status] ?? profile.status}</span>
              </div>
            </div>

            <dl className="text-muted-foreground grid gap-1.5 border-t pt-4 text-xs">
              <div className="flex justify-between gap-2">
                <dt>Membre depuis</dt>
                <dd className="text-foreground font-medium">{formatDate(profile.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Dernière connexion</dt>
                <dd className="text-foreground font-medium">
                  {profile.last_login_at ? formatDateTime(profile.last_login_at) : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Fuseau horaire</dt>
                <dd className="text-foreground font-medium">{profile.timezone}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="text-primary size-4" />
              Droits d&apos;accès
            </CardTitle>
            <CardDescription>
              {permissions.length} permission{permissions.length > 1 ? "s" : ""} accordée
              {permissions.length > 1 ? "s" : ""} à votre rôle, calculées côté serveur.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {permissionGroups.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune permission accordée.</p>
            ) : (
              permissionGroups.map((group) => (
                <div key={group.key} className="grid gap-1.5">
                  <p className="text-xs font-semibold tracking-wide uppercase">{group.label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.permissions.map((permission) => (
                      <span
                        key={permission}
                        className="bg-muted text-muted-foreground rounded-full border px-2 py-0.5 text-[11px]"
                      >
                        {PERMISSION_LABELS[permission]}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
