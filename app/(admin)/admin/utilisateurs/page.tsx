import type { Metadata } from "next";
import Link from "next/link";
import { Search, ShieldCheck, UserCheck, UserPlus, UserX, Users } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import {
  ACCOUNT_STATUS_LABEL,
  RoleBadges,
  UserAccountStatusBadge,
} from "@/components/admin/user-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { ROLE_LABEL } from "@/lib/permissions/roles";
import { getAdminUsers, getAdminUserStats } from "@/lib/services/admin-users";
import { formatDate } from "@/lib/utils/format";
import {
  ACCOUNT_STATUSES,
  ADMIN_USER_ROLES,
  adminAccountStatusFilterSchema,
  adminRoleFilterSchema,
} from "@/lib/validations/admin-users";
import type { AccountStatus, UserRoleDb } from "@/types/database";

export const metadata: Metadata = {
  title: "Utilisateurs",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  q?: string;
  role?: string;
  etat?: string;
  erreur?: string;
  maj?: string;
  compte?: string;
};

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("users.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const roleParsed = adminRoleFilterSchema.safeParse(query.role);
  const role: UserRoleDb | undefined = roleParsed.success ? roleParsed.data : undefined;
  const statusParsed = adminAccountStatusFilterSchema.safeParse(query.etat);
  const accountStatus: AccountStatus | undefined = statusParsed.success
    ? statusParsed.data
    : undefined;

  const [users, stats] = await Promise.all([
    getAdminUsers({ q: term, role, accountStatus }),
    getAdminUserStats(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Users className="text-primary size-5" />
            Utilisateurs
          </h1>
          <p className="text-muted-foreground text-sm">
            Comptes de la clinique, rôles attribués et état d&apos;activation.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/utilisateurs/nouveau">
            <UserPlus className="size-4" />
            Nouvel utilisateur
          </Link>
        </Button>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="Le rôle de l'utilisateur a été mis à jour." />
      ) : null}
      {query.compte ? (
        <FormAlert variant="success" message="Le statut du compte a été mis à jour." />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Comptes</p>
              <p className="text-2xl font-semibold">{stats.total}</p>
            </div>
            <Users className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Actifs</p>
              <p className="text-2xl font-semibold">{stats.active}</p>
            </div>
            <UserCheck className="text-success size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Désactivés</p>
              <p className="text-2xl font-semibold">{stats.inactive}</p>
            </div>
            <UserX className="text-destructive size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Administrateurs</p>
              <p className="text-2xl font-semibold">{stats.byRole.admin}</p>
            </div>
            <ShieldCheck className="text-primary size-5" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>
            Recherche par nom, email ou téléphone. Les 100 comptes les plus récents sont affichés.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <Input
              name="q"
              defaultValue={term}
              placeholder="Ex. : Diallo, patient@exemple.com"
              aria-label="Rechercher un utilisateur"
            />
            <select
              name="role"
              defaultValue={role ?? ""}
              aria-label="Filtrer par rôle"
              className={SELECT_CLASS}
            >
              <option value="">Tous les rôles</option>
              {ADMIN_USER_ROLES.map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABEL[value]}
                </option>
              ))}
            </select>
            <select
              name="etat"
              defaultValue={accountStatus ?? ""}
              aria-label="Filtrer par statut"
              className={SELECT_CLASS}
            >
              <option value="">Tous les statuts</option>
              {ACCOUNT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {ACCOUNT_STATUS_LABEL[value]}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              Appliquer
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Comptes</CardTitle>
          <CardDescription>
            {users.length} compte{users.length > 1 ? "s" : ""} affiché
            {users.length > 1 ? "s" : ""}. Cliquez pour gérer les rôles.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {users.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun utilisateur trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Modifiez les filtres ou invitez un utilisateur à créer un compte.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {users.map((user) => (
                <li key={user.id}>
                  <Link
                    href={`/admin/utilisateurs/${user.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm font-medium">
                        {user.first_name || user.last_name
                          ? `${user.first_name} ${user.last_name}`.trim()
                          : user.email}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {user.email}
                        {user.phone ? ` · ${user.phone}` : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <RoleBadges roles={user.roles} />
                      <UserAccountStatusBadge status={user.status} />
                      <span className="text-muted-foreground hidden text-xs sm:inline">
                        {formatDate(user.created_at)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
