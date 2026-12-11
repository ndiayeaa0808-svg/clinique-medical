import type { Metadata } from "next";
import Link from "next/link";

import { FormAlert } from "@/components/auth/form-alert";
import { SignInForm } from "@/components/auth/sign-in-form";
import { InstallAppButton } from "@/components/shared/install-app-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Connexion",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const passwordReset = params.reset === "success";
  const sessionExpired = params.expire === "1";
  const linkError = params.error === "auth";

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1">Connexion</CardTitle>
        <CardDescription>Accédez à votre espace sécurisé.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {!isSupabaseConfigured() ? (
          <FormAlert
            variant="error"
            message="Supabase n'est pas configuré. Renseignez les variables d'environnement dans .env.local."
          />
        ) : null}
        {passwordReset ? (
          <FormAlert
            variant="success"
            message="Votre mot de passe a été mis à jour. Vous pouvez maintenant vous connecter."
          />
        ) : null}
        {sessionExpired ? (
          <FormAlert
            variant="error"
            message="Votre session a expiré après une période d'inactivité. Reconnectez-vous."
          />
        ) : null}
        {linkError ? (
          <FormAlert
            variant="error"
            message="Le lien de réinitialisation est invalide ou expiré. Demandez-en un nouveau."
          />
        ) : null}
        <SignInForm redirectTo={next} />
        <div className="flex justify-center">
          <InstallAppButton />
        </div>
        <p className="text-muted-foreground text-center text-sm">
          Vous gérez une clinique ?{" "}
          <Link href="/inscription" className="text-foreground underline-offset-4 hover:underline">
            Créer un espace clinique
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
