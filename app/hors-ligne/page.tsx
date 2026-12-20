import type { Metadata } from "next";
import Link from "next/link";
import { CloudOff, RefreshCw, WifiOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Mode hors ligne",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <span className="bg-amber-500/10 text-amber-600 mx-auto mb-2 flex size-12 items-center justify-center rounded-full">
            <WifiOff className="size-6" />
          </span>
          <CardTitle as="h1" className="text-center">
            Mode hors ligne
          </CardTitle>
          <CardDescription className="text-center">
            L&apos;application continue de fonctionner sans connexion. Les écrans déjà
            consultés restent accessibles et vos actions sont mises en attente.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          <ul className="text-muted-foreground grid gap-2">
            <li className="flex items-start gap-2">
              <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Les actions réalisées hors ligne (formulaires, créations, modifications)
                sont conservées dans l&apos;onglet puis rejouées dès que le réseau revient.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <RefreshCw className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Gardez cet onglet ouvert jusqu&apos;au rétablissement de la connexion pour
                garantir la synchronisation. Les pages non encore mises en cache
                nécessitent Internet.
              </span>
            </li>
          </ul>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/">Retour à l&apos;accueil</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
