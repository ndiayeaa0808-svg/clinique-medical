import type { Metadata } from "next";
import Link from "next/link";
import { Archive, ExternalLink, Search } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/appointments/status";
import { requirePermission } from "@/lib/auth/session";
import {
  INVOICE_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  RECEIPT_STATUS_LABEL,
} from "@/lib/billing/status";
import {
  ARCHIVE_CATEGORIES,
  searchArchives,
  type ArchiveCategory,
  type ArchiveItem,
} from "@/lib/services/archives";
import { formatDateTime, formatXof, isValidIsoDate } from "@/lib/utils/format";
import type { UserRole } from "@/lib/permissions/roles";

export const metadata: Metadata = {
  title: "Archives",
};

const CATEGORY_LABEL: Record<ArchiveCategory, string> = {
  patients: "Patients",
  appointments: "Rendez-vous",
  consultations: "Consultations",
  prescriptions: "Ordonnances",
  invoices: "Factures",
  receipts: "Tickets de caisse",
  payments: "Paiements",
  documents: "Documents",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

const STATUS_LABEL: Record<string, string> = {
  ...APPOINTMENT_STATUS_LABEL,
  ...INVOICE_STATUS_LABEL,
  ...PAYMENT_STATUS_LABEL,
  ...RECEIPT_STATUS_LABEL,
  active: "Actif",
  archived: "Archivé",
};

function allowedCategories(permissions: readonly string[]): ArchiveCategory[] {
  const allowed: ArchiveCategory[] = [];
  if (permissions.includes("patients.view")) allowed.push("patients");
  if (permissions.includes("appointments.view")) allowed.push("appointments");
  if (permissions.includes("consultations.view")) allowed.push("consultations");
  if (permissions.includes("prescriptions.view")) allowed.push("prescriptions");
  if (permissions.includes("invoices.view")) allowed.push("invoices");
  if (permissions.includes("payments.view")) allowed.push("receipts", "payments");
  if (permissions.includes("medical_records.view")) allowed.push("documents");
  return allowed;
}

function itemHref(item: ArchiveItem, role: UserRole): string | null {
  switch (item.category) {
    case "patients":
      return item.patientId
        ? role === "doctor"
          ? `/medecin/patients/${item.patientId}`
          : `/reception/patients/${item.patientId}`
        : null;
    case "appointments":
      return role === "doctor"
        ? "/medecin/agenda"
        : role === "receptionist"
          ? "/reception/planning"
          : "/admin/rendez-vous";
    case "consultations":
      return `/medecin/consultations/${item.id}`;
    case "prescriptions":
      return `/medecin/ordonnances/${item.id}`;
    case "invoices":
      return role === "admin"
        ? `/admin/factures/${item.invoiceId ?? item.id}`
        : `/reception/factures/${item.invoiceId ?? item.id}`;
    case "receipts":
      return item.invoiceId
        ? role === "admin"
          ? `/admin/factures/${item.invoiceId}`
          : `/reception/factures/${item.invoiceId}`
        : role === "admin"
          ? "/admin/paiements"
          : "/reception/factures";
    case "payments":
      return item.invoiceId
        ? role === "admin"
          ? `/admin/factures/${item.invoiceId}`
          : `/reception/factures/${item.invoiceId}`
        : role === "admin"
          ? "/admin/paiements"
          : "/reception/factures";
    case "documents":
      return `/api/documents/${item.id}`;
  }
}

function statusLabel(item: ArchiveItem): string | null {
  if (!item.status) return null;
  return STATUS_LABEL[item.status] ?? item.status;
}

type SearchParams = {
  q?: string;
  categorie?: string;
  du?: string;
  au?: string;
  erreur?: string;
};

export default async function ArchivesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("archives.view");
  const query = await searchParams;
  const allowed = allowedCategories(session.permissions);
  const requestedCategory = ARCHIVE_CATEGORIES.find((category) => category === query.categorie);
  const category =
    requestedCategory && allowed.includes(requestedCategory) ? requestedCategory : undefined;
  const from = query.du && isValidIsoDate(query.du) ? query.du : undefined;
  const to = query.au && isValidIsoDate(query.au) ? query.au : undefined;

  const items = await searchArchives(
    { category, query: query.q, from, to },
    allowed,
  );

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Archive className="text-primary size-5" />
          Archives
        </h1>
        <p className="text-muted-foreground text-sm">
          Recherche transversale dans les dossiers, rendez-vous et documents financiers auxquels
          votre rôle a accès.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      {allowed.length === 0 ? (
        <FormAlert variant="error" message="Aucune catégorie d'archive accessible pour ce rôle." />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Rechercher</CardTitle>
              <CardDescription>
                Les 120 résultats les plus récents sont affichés. Affinez par catégorie ou période.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
                <label className="grid gap-1 text-sm lg:col-span-2">
                  <span className="text-muted-foreground text-xs font-medium">Recherche</span>
                  <Input
                    name="q"
                    defaultValue={query.q ?? ""}
                    placeholder="Nom, numéro, référence…"
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-muted-foreground text-xs font-medium">Catégorie</span>
                  <select name="categorie" defaultValue={category ?? ""} className={SELECT_CLASS}>
                    <option value="">Toutes</option>
                    {allowed.map((value) => (
                      <option key={value} value={value}>
                        {CATEGORY_LABEL[value]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-muted-foreground text-xs font-medium">Du</span>
                  <Input name="du" type="date" defaultValue={from ?? ""} />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-muted-foreground text-xs font-medium">Au</span>
                  <Input name="au" type="date" defaultValue={to ?? ""} />
                </label>
                <div className="lg:col-span-5">
                  <Button type="submit" size="sm">
                    <Search className="size-4" />
                    Rechercher
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Résultats</CardTitle>
              <CardDescription>
                {items.length} résultat{items.length > 1 ? "s" : ""} affiché
                {items.length > 1 ? "s" : ""}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {items.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucun résultat ne correspond aux critères.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-muted-foreground border-b text-left text-xs uppercase">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Catégorie</th>
                        <th className="py-2 pr-3 font-medium">Élément</th>
                        <th className="py-2 pr-3 font-medium">Patient</th>
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 pr-3 font-medium">Statut</th>
                        <th className="py-2 pr-3 text-right font-medium">Montant</th>
                        <th className="py-2 text-right font-medium">Lien</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => {
                        const href = itemHref(item, session.role);
                        return (
                          <tr key={`${item.category}-${item.id}`} className="border-b last:border-0">
                            <td className="py-2 pr-3 whitespace-nowrap">
                              <span className="bg-muted rounded px-2 py-0.5 text-xs">
                                {CATEGORY_LABEL[item.category]}
                              </span>
                            </td>
                            <td className="py-2 pr-3">
                              <span className="font-medium">{item.title}</span>
                              {item.subtitle ? (
                                <span className="text-muted-foreground block text-xs">
                                  {item.subtitle}
                                </span>
                              ) : null}
                            </td>
                            <td className="text-muted-foreground py-2 pr-3">
                              {item.patientName ?? "—"}
                            </td>
                            <td className="py-2 pr-3 whitespace-nowrap">
                              {formatDateTime(item.date)}
                            </td>
                            <td className="py-2 pr-3">{statusLabel(item) ?? "—"}</td>
                            <td className="py-2 pr-3 text-right">
                              {item.amountXof !== null ? formatXof(item.amountXof) : "—"}
                            </td>
                            <td className="py-2 text-right">
                              {href ? (
                                <Button asChild variant="ghost" size="sm">
                                  <Link href={href}>
                                    <ExternalLink className="size-4" />
                                    <span className="sr-only">Ouvrir</span>
                                  </Link>
                                </Button>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
