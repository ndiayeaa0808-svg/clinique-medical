import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, ReceiptText, Wallet } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { RECEIPT_STATUS_LABEL } from "@/lib/billing/status";
import { getCashReceipts } from "@/lib/services/cash";
import { formatDateTime, formatXof, todayInDakar } from "@/lib/utils/format";
import type { ReceiptStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Caisse et tickets",
};

type SearchParams = { statut?: string; jour?: string; erreur?: string; annule?: string };

const STATUS_FILTERS: { label: string; value?: ReceiptStatus }[] = [
  { label: "Tous" },
  { label: "Émis", value: "issued" },
  { label: "Annulés", value: "cancelled" },
];

export default async function ReceptionCashPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("payments.view");
  const query = await searchParams;

  const status =
    query.statut === "issued" || query.statut === "cancelled" ? query.statut : undefined;
  const today = todayInDakar();
  const date = query.jour === "aujourdhui" ? today : undefined;

  const receipts = await getCashReceipts({ status, date });

  const issued = receipts.filter((receipt) => receipt.status === "issued");
  const totalIssued = issued.reduce((sum, receipt) => sum + receipt.amount_xof, 0);

  const buildHref = (overrides: { statut?: ReceiptStatus; jour?: "aujourdhui" }) => {
    const params = new URLSearchParams();
    const nextStatus = overrides.statut === undefined ? status : overrides.statut;
    const nextJour = overrides.jour === undefined ? (date ? "aujourdhui" : undefined) : overrides.jour;
    if (nextStatus) params.set("statut", nextStatus);
    if (nextJour) params.set("jour", nextJour);
    const search = params.toString();
    return search ? `/reception/caisse?${search}` : "/reception/caisse";
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Wallet className="text-primary size-5" />
            Caisse et tickets
          </h1>
          <p className="text-muted-foreground text-sm">
            Tickets de caisse émis au comptoir (100 derniers). Un ticket émis est immuable.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/reception/factures">
            <ReceiptText className="size-4" />
            Encaisser une facture
          </Link>
        </Button>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.annule ? (
        <FormAlert variant="success" message="Le ticket de caisse a été annulé." />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Tickets affichés</p>
            <p className="text-2xl font-semibold">{receipts.length}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Encaissé (tickets émis)</p>
            <p className="text-2xl font-semibold">{formatXof(totalIssued)}</p>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="px-4">
            <p className="text-muted-foreground text-xs">Annulés</p>
            <p className="text-2xl font-semibold">
              {receipts.filter((receipt) => receipt.status === "cancelled").length}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((filter) => (
          <Button
            key={filter.label}
            asChild
            size="sm"
            variant={status === filter.value ? "default" : "outline"}
          >
            <Link href={buildHref({ statut: filter.value })}>{filter.label}</Link>
          </Button>
        ))}
        <span className="bg-border mx-1 hidden w-px sm:block" />
        <Button asChild size="sm" variant={date ? "default" : "outline"}>
          <Link href={date ? buildHref({ jour: undefined }) : buildHref({ jour: "aujourdhui" })}>
            Aujourd&apos;hui
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tickets de caisse</CardTitle>
          <CardDescription>Cliquez sur un ticket pour l&apos;imprimer ou l&apos;annuler.</CardDescription>
        </CardHeader>
        <CardContent>
          {receipts.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucun ticket de caisse.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Encaissez une facture pour générer un ticket.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {receipts.map((receipt) => (
                <li key={receipt.id}>
                  <Link
                    href={`/reception/caisse/${receipt.id}`}
                    className="hover:bg-accent -mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 transition-colors"
                  >
                    <div className="grid gap-0.5">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <Banknote className="text-muted-foreground size-4" />
                        {receipt.receipt_number}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {receipt.patient
                          ? `${receipt.patient.first_name} ${receipt.patient.last_name}`
                          : "Patient"}
                        {receipt.invoiceNumber ? ` · ${receipt.invoiceNumber}` : ""}
                        {` · ${formatDateTime(receipt.issued_at)}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="grid text-right">
                        <span className="text-sm font-medium">{formatXof(receipt.amount_xof)}</span>
                        {receipt.balance_xof > 0 ? (
                          <span className="text-muted-foreground text-xs">
                            Reste {formatXof(receipt.balance_xof)}
                          </span>
                        ) : (
                          <span className="text-success text-xs">Soldé</span>
                        )}
                      </div>
                      <span
                        className={
                          receipt.status === "issued"
                            ? "border-success/30 bg-success/10 text-success inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium"
                            : "border-muted-foreground/30 bg-muted text-muted-foreground inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium"
                        }
                      >
                        {RECEIPT_STATUS_LABEL[receipt.status]}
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
