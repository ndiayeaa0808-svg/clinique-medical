import type { Metadata } from "next";

import { FormAlert } from "@/components/auth/form-alert";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Créer une clinique",
};

export default function SignUpPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1">Créer une clinique</CardTitle>
        <CardDescription>
          Ouvrez l&apos;espace de votre clinique. Vos données resteront isolées des autres
          établissements.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {!isSupabaseConfigured() ? (
          <FormAlert
            variant="error"
            message="Supabase n'est pas configuré. Renseignez les variables d'environnement dans .env.local."
          />
        ) : null}
        <SignUpForm />
      </CardContent>
    </Card>
  );
}
