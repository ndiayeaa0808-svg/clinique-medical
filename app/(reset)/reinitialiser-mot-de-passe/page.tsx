import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, Link2 } from "lucide-react";

import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Réinitialiser le mot de passe",
};

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <Card>
        <CardHeader>
          <CardTitle as="h1" className="flex items-center gap-2">
            <Link2 className="text-destructive size-5" />
            Lien invalide ou expiré
          </CardTitle>
          <CardDescription>
            Ce lien de réinitialisation n&apos;est plus valide. Les liens expirent après un délai
            de sécurité, ou ont déjà été utilisés.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Button asChild className="w-full">
            <Link href="/mot-de-passe-oublie">
              <KeyRound className="size-4" />
              Demander un nouveau lien
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/connexion">Retour à la connexion</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1">Nouveau mot de passe</CardTitle>
        <CardDescription>
          Choisissez un nouveau mot de passe pour sécuriser votre compte.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ResetPasswordForm />
      </CardContent>
    </Card>
  );
}
