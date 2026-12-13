import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, ReceiptText } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/billing/status";
import { getInvoices, getPayments } from "@/lib/services/billing";
import { formatDate, formatDateTime, formatXof } from "@/lib/utils/format";
import type { PaymentMethod, PaymentStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Factures & paiements",
};

type SearchParams = {
  statut?: string;
  erreur?: string;
  moyen?: string;
  paiement?: string;
};

type InvoiceFilter = "unpaid" | "paid";

const FILTERS: { label: string; value?: InvoiceFilter }[] = [
  { label: "Toutes" },
  { label: "Impayées", value: "unpaid" },
  { label: "Payées", value: "paid" },
];

const PAYMENT_STATUSES: readonly PaymentStatus[] = ["pending", "confirmed", "failed", "refunded"];
const PAYMENT_METHODS: readonly PaymentMethod[] = ["cash", "wave", "orange_money", "other"];

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

function parsePaymentStatus(value: string | undefined): PaymentStatus | undefined {
  return value && PAYMENT_STATUSES.includes(value as PaymentStatus)
    ? (value as PaymentStatus)
    : undefined;
}

function parsePaymentMethod(value: string | undefined): PaymentMethod | undefined {
  return value && PAYMENT_METHODS.includes(value as PaymentMethod)
    ? (value as PaymentMethod)
    : undefined;
}

export default async function AdminInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("invoices.view");
  const query = await searchParams;
  const filter: InvoiceFilter | undefined =
    query.statut === "unpaid" || query.statut === "paid" ? query.statut : undefined;
  const paymentStatus = parsePaymentStatus(query.paiement);
  const paymentMethod = parsePaymentMethod(query.moyen);
  const [invoices, payments] = await Promise.all([
    getInvoices(filter ? { paymentState: filter } : undefined),
    getPayments({ status: paymentStatus, method: paymentMethod }),
  ]);

  const active = invoices.filter(
    (invoice) => invoice.status !== "cancelled" && invoice.status !== "refunded",
  );
  const outstanding = active.filter((invoice) => invoice.balance_xof > 0);
  const totalOutstanding = outstanding.reduce((sum, invoice) => sum + invoice.balance_xof, 0);
  const totalPaid = active.reduce((sum, invoice) => sum + invoice.amount_paid_xof, 0);

  const confirmedPayments = payments.filter((payment) => payment.status === "confirmed");
  const periodPaymentsTotal = confirmedPayments.reduce(
    (sum, payment) => sum + payment.amount_xof,
    0,
  );

  const buildHref = (value?: InvoiceFilter) =>
    value ? `/admin/factures?statut=${value}` : "/admin/factures";

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ReceiptText className="text-primary size-5" />
            Factures & paiements
          </h1>
          <p className="text-muted-foreground text-sm">
            Supervision des factures et journal des encaissements de la clinique.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="#journal-paiements">
            <Banknote className="size-4" />
            Journal des paiements
          </Link>
        </Button>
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
        {FILTERS.map((filterItem) => {
          const isActive = filter === filterItem.value;
          return (
            <Button
              key={filterItem.label}
              asChild
              size="sm"
              variant={isActive ? "default" : "outline"}
            >
              <Link href={buildHref(filterItem.value)}>{filterItem.label}</Link>
            </Button>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Liste</CardTitle>
          <CardDescription>Cliquez sur une facture pour consulter son détail.</CardDescription>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune facture.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les factures émises au comptoir apparaîtront ici.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {invoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link
                    href={`/admin/factures/${invoice.id}`}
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

      <Card id="journal-paiements">
        <CardHeader className="gap-3">
          <div className="grid gap-1">
            <CardTitle className="text-base">Journal des paiements</CardTitle>
            <CardDescription>
              {payments.length} paiement{payments.length > 1 ? "s" : ""} affiché
              {payments.length > 1 ? "s" : ""} · {formatXof(periodPaymentsTotal)} ·{" "}
              {confirmedPayments.length} confirmé{confirmedPayments.length > 1 ? "s" : ""}. Les 100
              derniers encaissements.
            </CardDescription>
          </div>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="grid gap-1">
              <label htmlFor="moyen" className="text-muted-foreground text-xs">
                Moyen
              </label>
              <select
                id="moyen"
                name="moyen"
                defaultValue={paymentMethod ?? ""}
                className={SELECT_CLASS}
              >
                <option value="">Tous les moyens</option>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABEL[method]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <label htmlFor="paiement" className="text-muted-foreground text-xs">
                Statut
              </label>
              <select
                id="paiement"
                name="paiement"
                defaultValue={paymentStatus ?? ""}
                className={SELECT_CLASS}
              >
                <option value="">Tous les statuts</option>
                {PAYMENT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {PAYMENT_STATUS_LABEL[value]}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" variant="outline" size="sm">
              Filtrer
            </Button>
          </form>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun paiement.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Les encaissements enregistrés au comptoir apparaîtront ici.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid min-w-0 gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      <Banknote className="text-muted-foreground size-4" />
                      {formatXof(payment.amount_xof)} · {PAYMENT_METHOD_LABEL[payment.method]}
                      <span className="text-muted-foreground text-xs font-normal">
                        {PAYMENT_STATUS_LABEL[payment.status]}
                      </span>
                    </span>
                    <span className="text-muted-foreground truncate text-xs">
                      {payment.patient
                        ? `${payment.patient.first_name} ${payment.patient.last_name}`
                        : "Patient"}
                      {payment.patient?.patient_number
                        ? ` · ${payment.patient.patient_number}`
                        : ""}
                      {` · ${formatDateTime(payment.paid_at)}`}
                      {payment.reference ? ` · ${payment.reference}` : ""}
                    </span>
                  </div>
                  {payment.invoiceNumber ? (
                    <Link
                      href={`/admin/factures/${payment.invoice_id}`}
                      className="text-primary text-xs underline-offset-4 hover:underline"
                    >
                      {payment.invoiceNumber}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
