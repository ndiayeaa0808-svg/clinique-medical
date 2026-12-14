import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessageSquare, Search } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { ContactStatusBadge } from "@/components/admin/contact-status-badge";
import { ContactStatusForm } from "@/components/admin/contact-status-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { getAdminContactMessages, getContactMessageStats } from "@/lib/services/admin-messages";
import { formatDateTime } from "@/lib/utils/format";
import type { ContactStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Messages",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

const STATUSES: { value: ContactStatus; label: string }[] = [
  { value: "new", label: "Nouveau" },
  { value: "read", label: "Lu" },
  { value: "replied", label: "Répondu" },
  { value: "archived", label: "Archivé" },
];

type SearchParams = {
  q?: string;
  statut?: string;
  maj?: string;
  erreur?: string;
};

function parseStatus(value: string | undefined): ContactStatus | undefined {
  return STATUSES.find((item) => item.value === value)?.value;
}

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("settings.view");
  const canEdit = session.permissions.includes("settings.update");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const status = parseStatus(query.statut);

  const [messages, stats] = await Promise.all([
    getAdminContactMessages({ q: term, status }),
    getContactMessageStats(),
  ]);

  const kpis = [
    { label: "Total", value: stats.total },
    { label: "Nouveaux", value: stats.new },
    { label: "Lus", value: stats.read },
    { label: "Répondus", value: stats.replied },
    { label: "Archivés", value: stats.archived },
  ];

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <MessageSquare className="text-primary size-5" />
          Messages
        </h1>
        <p className="text-muted-foreground text-sm">
          Messages reçus via le formulaire de contact du site public.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="Le statut du message a été mis à jour." />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="gap-2 py-4">
            <CardContent className="px-4">
              <p className="text-muted-foreground text-xs">{kpi.label}</p>
              <p className="text-xl font-semibold">{kpi.value.toLocaleString("fr-FR")}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <form method="get" className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            type="search"
            name="q"
            defaultValue={term}
            placeholder="Nom, e-mail, sujet…"
            className="pl-8"
          />
        </div>
        <select name="statut" defaultValue={status ?? ""} className={SELECT_CLASS}>
          <option value="">Tous les statuts</option>
          {STATUSES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Filtrer
        </Button>
      </form>

      {messages.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucun message ne correspond à votre recherche.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {messages.map((message) => (
            <li key={message.id}>
              <Card>
                <CardContent className="grid gap-3 px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/messages/${message.id}`}
                        className="font-medium hover:underline"
                      >
                        {message.subject}
                      </Link>
                      <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                        <span>{message.name}</span>
                        <span className="flex items-center gap-1">
                          <Mail className="size-3" /> {message.email}
                        </span>
                        <span>{formatDateTime(message.created_at)}</span>
                      </p>
                    </div>
                    <ContactStatusBadge status={message.status} />
                  </div>
                  <p className="text-muted-foreground line-clamp-2 text-sm">{message.message}</p>
                  {canEdit ? (
                    <ContactStatusForm
                      messageId={message.id}
                      status={message.status}
                      redirectTo="/admin/messages"
                    />
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
