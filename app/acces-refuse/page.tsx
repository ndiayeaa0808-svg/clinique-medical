import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { signOutAction } from "@/lib/auth/actions";

export const metadata: Metadata = {
  title: "Accès refusé",
};

export default function AccessDeniedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="grid max-w-md gap-4 text-center">
        <span className="bg-muted text-muted-foreground mx-auto flex size-12 items-center justify-center rounded-full">
          <ShieldAlert className="size-6" />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">
          Accès réservé au personnel
        </h1>
        <p className="text-muted-foreground text-sm">
          Cet espace est un logiciel interne de gestion médicale. Votre compte ne
          dispose pas d&apos;un accès au personnel. Contactez l&apos;administrateur
          si vous pensez qu&apos;il s&apos;agit d&apos;une erreur.
        </p>
        <form action={signOutAction} data-offline-skip>
          <Button type="submit" variant="outline">
            Se déconnecter
          </Button>
        </form>
      </div>
    </main>
  );
}
