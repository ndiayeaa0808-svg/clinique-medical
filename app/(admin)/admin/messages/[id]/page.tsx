import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Mail, MessageSquare, Phone } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { ContactStatusBadge } from "@/components/admin/contact-status-badge";
import { ContactStatusForm } from "@/components/admin/contact-status-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getAdminContactMessageById } from "@/lib/services/admin-messages";
import { formatDate } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Message de contact",
};

type SearchParams = { erreur?: string; maj?: string };

export default async function AdminContactMessagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("settings.view");
  const { id } = await params;
  const query = await searchParams;
  const message = await getAdminContactMessageById(id);

  if (!message) {
    notFound();
  }

  const redirectTo = `/admin/messages/${message.id}`;
  const mailto = `mailto:${message.email}?subject=${encodeURIComponent(`Re: ${message.subject}`)}`;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/messages">
            <ChevronLeft className="size-4" />
            Messages
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <MessageSquare className="text-primary size-5" />
            {message.subject}
          </h1>
          <ContactStatusBadge status={message.status} />
        </div>
        <p className="text-muted-foreground text-sm">
          Reçu le {formatDate(message.created_at)} de {message.name}.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="Le statut du message a été mis à jour." />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Message</CardTitle>
            <CardDescription>{message.subject}</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed whitespace-pre-line">{message.message}</p>
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Coordonnées</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <p className="font-medium">{message.name}</p>
              <p>
                <a
                  href={mailto}
                  className="inline-flex items-center gap-2 underline-offset-4 hover:underline"
                >
                  <Mail className="text-muted-foreground size-4" />
                  {message.email}
                </a>
              </p>
              {message.phone ? (
                <p>
                  <a
                    href={`tel:${message.phone.replace(/\s+/g, "")}`}
                    className="inline-flex items-center gap-2 underline-offset-4 hover:underline"
                  >
                    <Phone className="text-muted-foreground size-4" />
                    {message.phone}
                  </a>
                </p>
              ) : null}
              <Button asChild size="sm" variant="outline" className="w-fit">
                <a href={mailto}>
                  <Mail className="size-4" />
                  Répondre par email
                </a>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Suivi</CardTitle>
              <CardDescription>Marquez le message comme lu, répondu ou archivé.</CardDescription>
            </CardHeader>
            <CardContent>
              <ContactStatusForm
                messageId={message.id}
                status={message.status}
                redirectTo={redirectTo}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
