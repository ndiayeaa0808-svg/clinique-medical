import type { ReactNode } from "react";
import Link from "next/link";
import { HeartPulse } from "lucide-react";

import { getClinicSettings } from "@/lib/services/public";

export const dynamic = "force-dynamic";

export default async function ResetLayout({ children }: { children: ReactNode }) {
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
        <div className="w-full max-w-md">{children}</div>
      </main>

      <footer className="text-muted-foreground border-t py-4 text-center text-xs">
        Données médicales confidentielles — accès sécurisé
      </footer>
    </div>
  );
}
