import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ScrollText, Search } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import {
  AUDIT_ACTIONS,
  AUDIT_ACTION_CLASS,
  AUDIT_ACTION_LABEL,
  AUDIT_ENTITY_LABEL,
  AUDIT_ENTITY_TYPES,
  getAuditLogs,
  getAuditLogStats,
  parseAuditAction,
  parseAuditEntity,
} from "@/lib/services/admin-audit";
import { formatDateTime } from "@/lib/utils/format";
import type { Json } from "@/types/database";

export const metadata: Metadata = {
  title: "Journal d'audit",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  q?: string;
  action?: string;
  entite?: string;
  page?: string;
  erreur?: string;
};

function readPage(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function changedFields(metadata: Json | null): string[] {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return [];
  }
  const value = (metadata as { changed?: Json }).changed;
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("users.audit.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const action = parseAuditAction(query.action);
  const entityType = parseAuditEntity(query.entite);
  const page = readPage(query.page);

  const [logs, stats] = await Promise.all([
    getAuditLogs({ q: term, action, entityType, page }),
    getAuditLogStats(),
  ]);

  function buildHref(nextPage: number): string {
    const params = new URLSearchParams();
    if (action) params.set("action", action);
    if (entityType) params.set("entite", entityType);
    if (term) params.set("q", term);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/admin/audit?${qs}` : "/admin/audit";
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ScrollText className="text-primary size-5" />
          Journal d&apos;audit
        </h1>
        <p className="text-muted-foreground text-sm">
          Traçabilité des créations, modifications et suppressions sur les données sensibles.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Événements</p>
            <p className="text-2xl font-semibold">{stats.total}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Dernières 24 h</p>
            <p className="text-2xl font-semibold">{stats.last24h}</p>
          </CardContent>
        </Card>
        {AUDIT_ACTIONS.map((value) => (
          <Card key={value} className="gap-2 py-4">
            <CardContent className="px-4">
              <p className="text-muted-foreground text-xs">{AUDIT_ACTION_LABEL[value]}</p>
              <p className="text-2xl font-semibold">{stats.actions[value]}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>
            Recherche par acteur (nom ou email), filtres par action et par type d&apos;entité.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <Input
              name="q"
              defaultValue={term}
              placeholder="Rechercher un acteur"
              aria-label="Rechercher un acteur"
            />
            <select
              name="action"
              defaultValue={action ?? ""}
              aria-label="Filtrer par action"
              className={SELECT_CLASS}
            >
              <option value="">Toutes les actions</option>
              {AUDIT_ACTIONS.map((value) => (
                <option key={value} value={value}>
                  {AUDIT_ACTION_LABEL[value]}
                </option>
              ))}
            </select>
            <select
              name="entite"
              defaultValue={entityType ?? ""}
              aria-label="Filtrer par entité"
              className={SELECT_CLASS}
            >
              <option value="">Toutes les entités</option>
              {AUDIT_ENTITY_TYPES.map((value) => (
                <option key={value} value={value}>
                  {AUDIT_ENTITY_LABEL[value]}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              Appliquer
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Événements</CardTitle>
          <CardDescription>
            {logs.total} événement{logs.total > 1 ? "s" : ""} au total
            {logs.totalPages > 0 ? ` · page ${logs.page} sur ${logs.totalPages}` : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {logs.entries.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun événement trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les actions sensibles apparaîtront ici dès qu&apos;elles seront effectuées.
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y">
                {logs.entries.map((entry) => {
                  const fields = changedFields(entry.metadata);
                  const actionLabel =
                    AUDIT_ACTION_LABEL[entry.action as keyof typeof AUDIT_ACTION_LABEL] ??
                    entry.action;
                  const actionClass =
                    AUDIT_ACTION_CLASS[entry.action as keyof typeof AUDIT_ACTION_CLASS] ??
                    "border-border bg-muted text-muted-foreground";
                  return (
                    <li key={entry.id} className="grid gap-1 py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-medium ${actionClass}`}
                          >
                            {actionLabel}
                          </span>
                          <span className="text-sm font-medium">
                            {AUDIT_ENTITY_LABEL[
                              entry.entity_type as keyof typeof AUDIT_ENTITY_LABEL
                            ] ?? entry.entity_type}
                          </span>
                          {entry.entity_id ? (
                            <span className="text-muted-foreground font-mono text-xs">
                              {entry.entity_id.slice(0, 8)}
                            </span>
                          ) : null}
                        </div>
                        <span className="text-muted-foreground text-xs">
                          {formatDateTime(entry.created_at)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-muted-foreground">
                          {entry.actorName ?? entry.actorEmail ?? "Système"}
                          {entry.actor_role ? ` · ${entry.actor_role}` : ""}
                        </span>
                        {fields.length > 0 ? (
                          <span className="text-muted-foreground">
                            Champs : {fields.join(", ")}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {logs.totalPages > 1 ? (
                <div className="mt-4 flex items-center justify-between gap-2 border-t pt-4">
                  {logs.page > 1 ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={buildHref(logs.page - 1)}>
                        <ChevronLeft className="size-4" />
                        Précédent
                      </Link>
                    </Button>
                  ) : (
                    <span />
                  )}
                  {logs.page < logs.totalPages ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={buildHref(logs.page + 1)}>
                        Suivant
                        <ChevronRight className="size-4" />
                      </Link>
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
