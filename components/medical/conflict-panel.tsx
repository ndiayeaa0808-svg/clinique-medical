"use client";

import type { ReactNode } from "react";

import { DRAFT_CONFLICT_INFO } from "@/lib/medical/versioning";

export type ConflictComparisonField = {
  key: string;
  label: string;
  local: string;
  server: string;
};

function displayValue(value: string): string {
  const trimmed = value.trim();
  return trimmed === "" ? "—" : trimmed;
}

export function DraftConflictPanel({
  entityLabel,
  message,
  localVersion,
  serverVersion,
  fields,
  actions,
}: {
  entityLabel: string;
  message: string | null;
  localVersion: number;
  serverVersion: number;
  fields: ConflictComparisonField[];
  actions: ReactNode;
}) {
  const differences = fields.filter((field) => field.local.trim() !== field.server.trim());
  return (
    <section
      role="alert"
      aria-live="assertive"
      className="grid gap-3 rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm dark:border-rose-900 dark:bg-rose-950/40"
    >
      <div className="grid gap-1">
        <h2 className="text-base font-semibold text-rose-900 dark:text-rose-100">
          Conflit de version — {entityLabel}
        </h2>
        <p className="text-rose-800 dark:text-rose-200">{DRAFT_CONFLICT_INFO}</p>
        {message ? <p className="text-xs text-rose-700 dark:text-rose-300">{message}</p> : null}
        <p className="text-xs text-rose-700 dark:text-rose-300">
          {fields.length > 0
            ? `Votre saisie locale (version ${localVersion}) diffère de la version enregistrée sur le serveur (version ${serverVersion}). ${differences.length} champ${differences.length > 1 ? "s" : ""} divergent${differences.length > 1 ? "" : ""}.`
            : `Votre action locale (version ${localVersion}) n'a pas été appliquée : la version serveur (version ${serverVersion}) a changé entre-temps.`}
        </p>
      </div>

      {fields.length > 0 ? (
        <div className="bg-background overflow-x-auto rounded-md border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/60">
              <tr>
                <th className="px-3 py-2 font-medium">Champ</th>
                <th className="px-3 py-2 font-medium">Ma saisie</th>
                <th className="px-3 py-2 font-medium">Version serveur</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((field) => {
                const differs = field.local.trim() !== field.server.trim();
                return (
                  <tr
                    key={field.key}
                    data-conflict-field={field.key}
                    data-differs={differs ? "1" : "0"}
                    className={
                      differs ? "border-t bg-amber-50/70 dark:bg-amber-950/30" : "border-t"
                    }
                  >
                    <th scope="row" className="px-3 py-2 align-top font-medium whitespace-nowrap">
                      {field.label}
                    </th>
                    <td className="max-w-xs px-3 py-2 align-top break-words whitespace-pre-wrap">
                      {displayValue(field.local)}
                    </td>
                    <td className="max-w-xs px-3 py-2 align-top break-words whitespace-pre-wrap">
                      {displayValue(field.server)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </section>
  );
}
