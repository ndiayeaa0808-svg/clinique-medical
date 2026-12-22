import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, UserPlus } from "lucide-react";

import { UserCreateForm } from "@/components/admin/user-create-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Nouvel utilisateur",
};

export default async function AdminNewUserPage() {
  await requirePermission("users.create");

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
            connexion. Chaque nouveau compte reçoit automatiquement les accès administrateur et
            médecin avec tous les onglets.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UserCreateForm />
        </CardContent>
      </Card>
    </div>
  );
}
