import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Banknote, Hourglass, Phone, UserPlus, Wallet } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { CheckInForm } from "@/components/reception/check-in-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { payInvoiceBalanceFormAction } from "@/lib/actions/billing";
import { requireRole } from "@/lib/auth/session";
import { INVOICE_STATUS_CLASS, INVOICE_STATUS_LABEL } from "@/lib/billing/status";
import { getPendingInvoices } from "@/lib/services/billing";
import { getActiveServices } from "@/lib/services/public";
import { cn } from "@/lib/utils";
import { formatDateTime, formatXof } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Accueil · Arrivées",
};

const PAYMENT_METHODS = [
  { value: "cash", label: "Espèces" },
  { value: "wave", label: "Wave" },
  { value: "orange_money", label: "Orange Money" },
  { value: "other", label: "Autre" },
];

type SearchParams = {
  ok?: string;
  existant?: string;
  facture?: string;
  erreur?: string;
};

export default async function AccueilPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requireRole(["receptionist", "admin"]);
  const query = await searchParams;
  const canCheckIn =
    session.permissions.includes("patients.create") &&
    session.permissions.includes("invoices.create");
  const canPay = session.permissions.includes("payments.create");

  const [services, pending] = await Promise.all([getActiveServices(), getPendingInvoices(50)]);

  const totalDue = pending.reduce((sum, invoice) => sum + invoice.balance_xof, 0);
  const highlighted = query.facture;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Accueil · Arrivées</h1>
          <p className="text-muted-foreground text-sm">
            Enregistrez un arrivant avec sa prestation, puis encaissez son dossier quand vous le
            souhaitez (avant ou après la consultation).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/reception/guichet">
              <UserPlus className="size-4" />
              Patient déjà enregistré
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/reception/factures?statut=unpaid">Factures impayées</Link>
          </Button>
        </div>
      </div>

      {query.ok ? (
        <FormAlert
          variant="success"
          message={
            query.existant
              ? "Dossier existant réutilisé : une nouvelle facture a été ajoutée aux dossiers en attente."
              : "Arrivant enregistré : le dossier est en attente d'encaissement."
          }
        />
      ) : null}
      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
              <Hourglass className="size-4" />
            </span>
            <div className="grid">
              <span className="text-2xl leading-none font-semibold">{pending.length}</span>
              <span className="text-muted-foreground text-xs">Dossiers en attente</span>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
              <Wallet className="size-4" />
            </span>
            <div className="grid">
              <span className="text-2xl leading-none font-semibold">{formatXof(totalDue)}</span>
              <span className="text-muted-foreground text-xs">Reste à encaisser</span>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-md">
              <Banknote className="size-4" />
            </span>
            <div className="grid">
              <span className="text-2xl leading-none font-semibold">{services.length}</span>
              <span className="text-muted-foreground text-xs">Prestations disponibles</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="text-primary size-4" />
              Nouvel arrivant
            </CardTitle>
            <CardDescription>
              Identité du patient + prestation. Le dossier reste en attente jusqu&apos;à
              l&apos;encaissement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canCheckIn ? (
              <CheckInForm services={services} />
            ) : (
              <p className="text-muted-foreground text-sm">
                Vous n&apos;avez pas la permission d&apos;enregistrer un patient.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Hourglass className="text-primary size-4" />
              Dossiers en attente
            </CardTitle>
            <CardDescription>
              Encaissez maintenant ou plus tard, avant comme après la consultation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {pending.length === 0 ? (
              <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
                <p className="text-sm font-medium">Aucun dossier en attente.</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Les arrivants enregistrés apparaîtront ici jusqu&apos;à leur encaissement.
                </p>
              </div>
            ) : (
              <ul className="divide-y">
                {pending.map((invoice) => {
                  const patient = invoice.patient;
                  return (
                    <li
                      key={invoice.id}
                      className={cn(
                        "grid gap-3 py-4 first:pt-0 last:pb-0",
                        highlighted === invoice.id && "bg-primary/5 -mx-3 rounded-md px-3",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="grid min-w-0 gap-0.5">
                          <Link
                            href={patient ? `/reception/patients/${patient.id}` : "#"}
                            className="truncate text-sm font-medium hover:underline"
                          >
                            {patient
                              ? `${patient.first_name} ${patient.last_name}`
                              : "Patient inconnu"}
                          </Link>
                          <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                            {patient?.patient_number ? <span>{patient.patient_number}</span> : null}
                            {patient?.phone ? (
                              <span className="flex items-center gap-1">
                                <Phone className="size-3" />
                                {patient.phone}
                              </span>
                            ) : null}
                            <span>{formatDateTime(invoice.issued_at)}</span>
                          </span>
                          <span className="text-xs font-medium">
                            {invoice.serviceLabel ?? "Prestation"}
                          </span>
                        </div>
                        <div className="grid gap-1 text-right">
                          <span className="text-sm font-semibold">
                            {formatXof(invoice.balance_xof)}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            reste · total {formatXof(invoice.total_xof)}
                          </span>
                          <span
                            className={cn(
                              "ml-auto inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-xs font-medium",
                              INVOICE_STATUS_CLASS[invoice.status],
                            )}
                          >
                            {INVOICE_STATUS_LABEL[invoice.status]}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canPay ? (
                          <form
                            action={payInvoiceBalanceFormAction}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <input type="hidden" name="invoiceId" value={invoice.id} />
                            <input type="hidden" name="redirectTo" value="/reception/accueil" />
                            <select
                              name="method"
                              defaultValue="cash"
                              aria-label={`Mode de paiement pour ${patient ? `${patient.first_name} ${patient.last_name}` : invoice.invoice_number}`}
                              className="border-input h-8 rounded-md border bg-transparent px-2 text-xs"
                            >
                              {PAYMENT_METHODS.map((method) => (
                                <option key={method.value} value={method.value}>
                                  {method.label}
                                </option>
                              ))}
                            </select>
                            <SubmitButton size="sm" pendingLabel="Encaissement…">
                              <Banknote className="size-4" />
                              Encaisser {formatXof(invoice.balance_xof)}
                            </SubmitButton>
                          </form>
                        ) : null}
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/reception/factures/${invoice.id}`}>
                            Détails
                            <ArrowRight className="size-4" />
                          </Link>
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
