import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, FileText, ReceiptText, UserRound } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { OfflineReceiptForm } from "@/components/reception/offline-receipt-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import { getInvoices } from "@/lib/services/billing";
import { getClinicSettings } from "@/lib/services/public";
import { formatDate, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Factures",
};

type InvoiceFilter = "unpaid" | "paid";

type SearchParams = { statut?: string; paiement?: string; erreur?: string };

const FILTERS: { label: string; value?: InvoiceFilter }[] = [
  { label: "Toutes" },
  { label: "Impayées", value: "unpaid" },
  { label: "Payées", value: "paid" },
];

const PAYMENT_METHODS = ["cash", "wave", "orange_money", "other"] as const;

export default async function ReceptionInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("invoices.view");
  const query = await searchParams;
  const filter: InvoiceFilter | undefined =
    query.statut === "unpaid" || query.statut === "paid" ? query.statut : undefined;

  const [invoices, clinic] = await Promise.all([
    getInvoices(filter ? { paymentState: filter } : undefined),
    getClinicSettings(),
  ]);

  const active = invoices.filter(
    (invoice) => invoice.status !== "cancelled" && invoice.status !== "refunded",
  );
  const outstanding = active.filter((invoice) => invoice.balance_xof > 0);
  const totalOutstanding = outstanding.reduce((sum, invoice) => sum + invoice.balance_xof, 0);
  const totalPaid = active.reduce((sum, invoice) => sum + invoice.amount_paid_xof, 0);

  const currentHref = filter ? `/reception/factures?statut=${filter}` : "/reception/factures";
  const buildHref = (value?: InvoiceFilter) =>
    value ? `/reception/factures?statut=${value}` : "/reception/factures";

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ReceiptText className="text-primary size-5" />
          Factures &amp; paiements
        </h1>
        <p className="text-muted-foreground text-sm">
          Toutes les factures de la clinique (100 dernières), filtrables par solde et encaissables
          directement.
        </p>
      </div>

      {query.paiement ? (
        <FormAlert variant="success" message="Le paiement a été enregistré." />
      ) : null}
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
        {FILTERS.map((item) => {
          const isActive = filter === item.value;
          return (
            <Button key={item.label} asChild size="sm" variant={isActive ? "default" : "outline"}>
              <Link href={buildHref(item.value)}>{item.label}</Link>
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
          <CardDescription>
            Le statut « impayée » regroupe les factures sans paiement et celles partiellement
            réglées.
          </CardDescription>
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
              {invoices.map((invoice) => {
                const isOpen = invoice.status !== "cancelled" && invoice.status !== "refunded";
                const canPay = isOpen && invoice.balance_xof > 0;

                return (
                  <li key={invoice.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="grid gap-0.5">
                        <Link
                          href={`/reception/factures/${invoice.id}`}
                          className="flex items-center gap-2 text-sm font-medium hover:underline"
                        >
                          <Banknote className="text-muted-foreground size-4" />
                          {invoice.invoice_number}
                        </Link>
                        <span className="text-muted-foreground flex flex-wrap items-center gap-1 text-xs">
                          <Link
                            href={`/reception/patients/${invoice.patient_id}`}
                            className="hover:text-foreground inline-flex items-center gap-1 hover:underline"
                          >
                            <UserRound className="size-3" />
                            {invoice.patient
                              ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                              : "Patient"}
                          </Link>
                          {invoice.patient?.patient_number
                            ? ` · ${invoice.patient.patient_number}`
                            : ""}
                          {` · ${formatDate(invoice.issued_at)}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="grid text-right">
                          <span className="text-sm font-medium">
                            {formatXof(invoice.total_xof)}
                          </span>
                          {invoice.balance_xof > 0 ? (
                            <span className="text-muted-foreground text-xs">
                              Payé {formatXof(invoice.amount_paid_xof)} · Reste{" "}
                              {formatXof(invoice.balance_xof)}
                            </span>
                          ) : (
                            <span className="text-success text-xs">Soldée</span>
                          )}
                        </div>
                        <InvoiceStatusBadge status={invoice.status} />
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/reception/patients/${invoice.patient_id}`}>
                          Dossier patient
                        </Link>
                      </Button>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/reception/factures/${invoice.id}`}>Ouvrir</Link>
                      </Button>
                      {canPay ? (
                        <OfflineReceiptForm
                          operation="record_payment"
                          label="Encaissement du solde"
                          className="flex flex-wrap items-center gap-2"
                          receipt={{
                            patientName: invoice.patient
                              ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                              : "Patient",
                            patientNumber: invoice.patient?.patient_number ?? null,
                            invoiceNumber: invoice.invoice_number,
                            clinicName: clinic.name,
                            totalXof: invoice.total_xof,
                            balanceBeforeXof: invoice.balance_xof,
                            amountXof: invoice.balance_xof,
                            method: "cash",
                          }}
                        >
                          <input type="hidden" name="invoiceId" value={invoice.id} />
                          <input type="hidden" name="amountXof" value={invoice.balance_xof} />
                          <input type="hidden" name="redirectTo" value={currentHref} />
                          <select
                            name="method"
                            defaultValue="cash"
                            aria-label="Moyen de paiement"
                            className="border-input h-8 rounded-md border bg-transparent px-2 text-xs"
                          >
                            {PAYMENT_METHODS.map((method) => (
                              <option key={method} value={method}>
                                {PAYMENT_METHOD_LABEL[method]}
                              </option>
                            ))}
                          </select>
                          <Button type="submit" size="sm">
                            <Banknote className="size-4" />
                            Encaisser le solde
                          </Button>
                        </OfflineReceiptForm>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
