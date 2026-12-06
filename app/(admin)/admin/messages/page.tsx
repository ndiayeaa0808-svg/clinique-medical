import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, MessageSquare, Search } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { ContactStatusBadge } from "@/components/admin/contact-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth/session";
import { getAdminContactMessages, getContactMessageStats } from "@/lib/services/admin-messages";
import { formatDate } from "@/lib/utils/format";
import type { ContactStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Messages",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  q?: string;
  statut?: string;
  erreur?: string;
  maj?: string;
};

function parseStatus(value: string | undefined): ContactStatus | undefined {
  return value === "new" || value === "read" || value === "replied" || value === "archived"
    ? value
    : undefined;
}

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRole("admin");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const status = parseStatus(query.statut);

  const [messages, stats] = await Promise.all([
    getAdminContactMessages({ q: term, status }),
    getContactMessageStats(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <MessageSquare className="text-primary size-5" />
          Messages de contact
        </h1>
        <p className="text-muted-foreground text-sm">
          Demandes envoyées depuis le formulaire public de contact.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="Le statut du message a été mis à jour." />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Total</p>
            <p className="text-2xl font-semibold">{stats.total}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Nouveaux</p>
            <p className="text-2xl font-semibold">{stats.new}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Lus</p>
            <p className="text-2xl font-semibold">{stats.read}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Répondus</p>
            <p className="text-2xl font-semibold">{stats.replied}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Archivés</p>
            <p className="text-2xl font-semibold">{stats.archived}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>
            Recherche par nom, email, objet ou contenu, filtre par statut.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <Input
              name="q"
              defaultValue={term}
              placeholder="Rechercher un message"
              aria-label="Rechercher un message"
            />
            <select
              name="statut"
              defaultValue={status ?? ""}
              aria-label="Filtrer par statut"
              className={SELECT_CLASS}
            >
              <option value="">Tous les statuts</option>
              <option value="new">Nouveaux</option>
              <option value="read">Lus</option>
              <option value="replied">Répondus</option>
              <option value="archived">Archivés</option>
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
          <CardTitle className="text-base">Boîte de réception</CardTitle>
          <CardDescription>
            {messages.length} message{messages.length > 1 ? "s" : ""} affiché
            {messages.length > 1 ? "s" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {messages.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun message trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Modifiez les filtres ou attendez une nouvelle demande.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {messages.map((message) => (
                <li key={message.id}>
                  <Link
                    href={`/admin/messages/${message.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="flex items-center gap-2 truncate text-sm font-medium">
                        {message.name}
                        {message.status === "new" ? (
                          <span className="bg-primary size-1.5 shrink-0 rounded-full" />
                        ) : null}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {message.subject}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {message.email}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-muted-foreground text-xs">
                        {formatDate(message.created_at)}
                      </span>
                      <ContactStatusBadge status={message.status} />
                      <ChevronRight className="text-muted-foreground size-4" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
