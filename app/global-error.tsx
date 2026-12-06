"use client";

import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body>
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
          <h1 className="text-xl font-semibold">Une erreur inattendue est survenue</h1>
          <p className="text-muted-foreground max-w-md text-sm">
            Le service est momentanément indisponible. Veuillez réessayer.
          </p>
          {error.digest ? (
            <p className="text-muted-foreground font-mono text-xs">Référence : {error.digest}</p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-md px-4 py-2 text-sm font-medium"
          >
            Réessayer
          </button>
        </div>
      </body>
    </html>
  );
}
