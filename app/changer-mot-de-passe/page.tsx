import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HeartPulse, LogOut } from "lucide-react";

import { ChangeRequiredPasswordForm } from "@/components/auth/change-required-password-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { signOutAction } from "@/lib/auth/actions";
import { getSessionContext } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/permissions/roles";
import { getClinicSettings } from "@/lib/services/public";

export const metadata: Metadata = {
  title: "Changement de mot de passe",
};

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const context = await getSessionContext();

  if (!context) {
    redirect("/connexion");
  }

  if (!context.profile.must_change_password) {
    redirect(ROLE_HOME[context.role]);
  }

  const clinic = await getClinicSettings();
  const clinicName = clinic.name?.trim() || "Clinique Médicale";

  return (
    <div className="bg-muted/40 flex min-h-screen flex-col">
      <header className="bg-background border-b">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <HeartPulse className="text-primary size-5" />
            <span>{clinicName}</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <Card>
            <CardHeader>
              <CardTitle as="h1">Changement de mot de passe requis</CardTitle>
              <CardDescription>
                Pour votre première connexion, définissez un mot de passe personnel.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <ChangeRequiredPasswordForm />
              <form action={signOutAction} data-offline-skip>
                <Button type="submit" variant="ghost" size="sm" className="w-full">
                  <LogOut className="size-4" />
                  Se déconnecter
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </main>

      <footer className="text-muted-foreground border-t py-4 text-center text-xs">
        Données médicales confidentielles — accès sécurisé
      </footer>
    </div>
  );
}
