import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { FormAlert } from "@/components/auth/form-alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Mot de passe oublié",
};

export default function ForgotPasswordPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1">Mot de passe oublié</CardTitle>
        <CardDescription>
          Saisissez l&apos;adresse email associée à votre compte pour recevoir un lien de
          réinitialisation.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {!isSupabaseConfigured() ? (
          <FormAlert
            variant="error"
            message="Supabase n'est pas configuré. Renseignez les variables d'environnement dans .env.local."
          />
        ) : null}
        <ForgotPasswordForm />
      </CardContent>
    </Card>
  );
}
