import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/billing/status";
import { getPayments } from "@/lib/services/billing";
import { formatDateTime, formatXof } from "@/lib/utils/format";
import type { PaymentMethod, PaymentStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Paiements",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

const PAYMENT_METHODS: readonly PaymentMethod[] = ["cash", "wave", "orange_money", "other"];
const PAYMENT_STATUSES: readonly PaymentStatus[] = ["pending", "confirmed", "failed", "refunded"];

type SearchParams = { statut?: string; methode?: string };

function parseStatus(value: string | undefined): PaymentStatus | undefined {
  return PAYMENT_STATUSES.find((status) => status === value);
}

function parseMethod(value: string | undefined): PaymentMethod | undefined {
  return PAYMENT_METHODS.find((method) => method === value);
}

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRole("admin");
  const query = await searchParams;
  const status = parseStatus(query.statut);
  const method = parseMethod(query.methode);
  const payments = await getPayments({ status, method });

  const confirmed = payments.filter((payment) => payment.status === "confirmed");
  const totalConfirmed = confirmed.reduce((sum, payment) => sum + payment.amount_xof, 0);
  const pending = payments.filter((payment) => payment.status === "pending");

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Banknote className="text-primary size-5" />
          Paiements
        </h1>
        <p className="text-muted-foreground text-sm">
          Journal des encaissements (100 derniers paiements), tous moyens confondus.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Paiements affichés</p>
            <p className="text-2xl font-semibold">{payments.length}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Total confirmé</p>
            <p className="text-2xl font-semibold">{formatXof(totalConfirmed)}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">En attente</p>
            <p className="text-2xl font-semibold">{pending.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>Filtres par statut et par moyen de paiement.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-2 sm:grid-cols-[auto_auto_auto]">
            <select
              name="statut"
              defaultValue={status ?? ""}
              aria-label="Filtrer par statut"
              className={SELECT_CLASS}
            >
              <option value="">Tous les statuts</option>
              {PAYMENT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {PAYMENT_STATUS_LABEL[value]}
                </option>
              ))}
            </select>
            <select
              name="methode"
              defaultValue={method ?? ""}
              aria-label="Filtrer par moyen de paiement"
              className={SELECT_CLASS}
            >
              <option value="">Tous les moyens</option>
              {PAYMENT_METHODS.map((value) => (
                <option key={value} value={value}>
                  {PAYMENT_METHOD_LABEL[value]}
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
          <CardTitle className="text-base">Encaissements</CardTitle>
          <CardDescription>Cliquez sur une ligne pour ouvrir la facture associée.</CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun paiement trouvé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Modifiez les filtres ou attendez un encaissement au comptoir.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {payments.map((payment) => (
                <li key={payment.id}>
                  <Link
                    href={`/admin/factures/${payment.invoice_id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid min-w-0 gap-0.5">
                      <span className="text-sm font-medium">
                        {formatXof(payment.amount_xof)} · {PAYMENT_METHOD_LABEL[payment.method]}
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {payment.patient
                          ? `${payment.patient.first_name} ${payment.patient.last_name}`
                          : "Patient"}
                        {payment.invoiceNumber ? ` · ${payment.invoiceNumber}` : ""}
                        {payment.reference ? ` · ${payment.reference}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-muted-foreground text-xs">
                        {formatDateTime(payment.paid_at)}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {PAYMENT_STATUS_LABEL[payment.status]}
                      </span>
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
