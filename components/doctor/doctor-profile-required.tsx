import Link from "next/link";
import { Stethoscope, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function DoctorProfileRequired({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
}) {
  const HeadingIcon = Icon ?? Stethoscope;

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <HeadingIcon className="text-primary size-5" />
          {title}
        </h1>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>

      <Card>
        <CardContent className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <span className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-full">
            <Stethoscope className="size-6" />
          </span>
          <div className="grid max-w-md gap-1">
            <p className="text-base font-semibold">Profil médecin incomplet</p>
            <p className="text-muted-foreground text-sm">
              Votre compte possède bien le rôle médecin, mais aucune fiche praticien active
              n&apos;est encore configurée. Contactez l&apos;administration de la clinique pour
              activer votre accès aux patients et aux dossiers.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/medecin/agenda">Retour à l&apos;agenda</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
