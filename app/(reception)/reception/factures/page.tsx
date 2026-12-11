import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, FileText, ReceiptText } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getInvoices } from "@/lib/services/billing";
import { formatDate, formatXof } from "@/lib/utils/format";
import { invoiceStatusFilterSchema } from "@/lib/validations/billing";
import type { InvoiceStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Factures",
};

type SearchParams = { statut?: string; erreur?: string };

const FILTERS: { label: string; value?: InvoiceStatus }[] = [
  { label: "Toutes" },
  { label: "Impayées", value: "unpaid" },
  { label: "Partielles", value: "partially_paid" },
  { label: "Payées", value: "paid" },
];

export default async function ReceptionInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("invoices.view");
  const query = await searchParams;
  const statusParsed = invoiceStatusFilterSchema.safeParse(query.statut);
  const status = statusParsed.success ? statusParsed.data : undefined;
  const invoices = await getInvoices({ status });

  const active = invoices.filter(
    (invoice) => invoice.status !== "cancelled" && invoice.status !== "refunded",
  );
  const outstanding = active.filter((invoice) => invoice.balance_xof > 0);
  const totalOutstanding = outstanding.reduce((sum, invoice) => sum + invoice.balance_xof, 0);
  const totalPaid = active.reduce((sum, invoice) => sum + invoice.amount_paid_xof, 0);

  const buildHref = (value?: InvoiceStatus) =>
    value ? `/reception/factures?statut=${value}` : "/reception/factures";

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ReceiptText className="text-primary size-5" />
          Factures
        </h1>
        <p className="text-muted-foreground text-sm">
          Encaissements du comptoir et suivi des soldes (100 dernières factures).
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Factures affichées</p>
            <p className="text-2xl font-semibold">{invoices.length}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Solde restant dû</p>
            <p className="text-2xl font-semibold">{formatXof(totalOutstanding)}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Encaissé</p>
            <p className="text-2xl font-semibold">{formatXof(totalPaid)}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => {
          const isActive = status === filter.value;
          return (
            <Button
              key={filter.label}
              asChild
              size="sm"
              variant={isActive ? "default" : "outline"}
            >
              <Link href={buildHref(filter.value)}>{filter.label}</Link>
            </Button>
          );
        })}
        <Button asChild size="sm" variant="ghost">
          <Link href="/reception/patients">
            <FileText className="size-4" />
            Créer depuis un patient
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Liste</CardTitle>
          <CardDescription>Cliquez sur une facture pour encaisser un paiement.</CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune facture.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Créez une facture depuis le dossier d&apos;un patient.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {invoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link
                    href={`/reception/factures/${invoice.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid gap-0.5">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <Banknote className="text-muted-foreground size-4" />
                        {invoice.invoice_number}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {invoice.patient
                          ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                          : "Patient"}
                        {invoice.patient?.patient_number
                          ? ` · ${invoice.patient.patient_number}`
                          : ""}
                        {` · ${formatDate(invoice.issued_at)}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="grid text-right">
                        <span className="text-sm font-medium">{formatXof(invoice.total_xof)}</span>
                        {invoice.balance_xof > 0 ? (
                          <span className="text-muted-foreground text-xs">
                            Reste {formatXof(invoice.balance_xof)}
                          </span>
                        ) : (
                          <span className="text-success text-xs">Soldée</span>
                        )}
                      </div>
                      <InvoiceStatusBadge status={invoice.status} />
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
