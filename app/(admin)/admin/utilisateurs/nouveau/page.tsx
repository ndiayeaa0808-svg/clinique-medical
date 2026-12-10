import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, UserPlus } from "lucide-react";

import { UserCreateForm } from "@/components/admin/user-create-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import { getRolePermissionDefaults } from "@/lib/services/admin-users";
import { ADMIN_STAFF_ROLES } from "@/lib/validations/admin-users";

export const metadata: Metadata = {
  title: "Nouvel utilisateur",
};

export default async function AdminNewUserPage() {
  const session = await requirePermission("users.create");
  const rolePermissionDefaults = await getRolePermissionDefaults(ADMIN_STAFF_ROLES);
  const canManagePermissions = session.permissions.includes(PERMISSIONS.USERS_PERMISSIONS_MANAGE);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/utilisateurs">
            <ChevronLeft className="size-4" />
            Utilisateurs
          </Link>
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <UserPlus className="text-primary size-5" />
          Nouvel utilisateur
        </h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Créer un compte du personnel</CardTitle>
          <CardDescription>
            Un mot de passe provisoire est généré. Le collaborateur devra le changer à sa première
            connexion. Les permissions sont pré-cochées selon le rôle et peuvent être ajustées.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UserCreateForm
            rolePermissionDefaults={rolePermissionDefaults}
            canManagePermissions={canManagePermissions}
          />
        </CardContent>
      </Card>
    </div>
  );
}
