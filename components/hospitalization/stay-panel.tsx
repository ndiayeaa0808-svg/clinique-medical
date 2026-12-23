import Link from "next/link";
import { BedDouble, ClipboardList, Plus, ReceiptText, Trash2 } from "lucide-react";

import { HospitalizationChargeForm } from "@/components/hospitalization/charge-form";
import { InvoiceStatusBadge } from "@/components/reception/invoice-status-badge";
import { ConfirmSubmitButton } from "@/components/shared/confirm-submit-button";
import { OfflineForm } from "@/components/shared/offline-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActiveHospitalization } from "@/lib/services/hospitalization";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime, formatXof } from "@/lib/utils/format";
import type {
  HospitalizationRow,
  HospitalizationStatus,
  ServiceRow,
} from "@/types/database";

const STATUS_LABEL: Record<HospitalizationStatus, string> = {
  admitted: "En cours",
  discharged: "Sortie",
  cancelled: "Annulé",
};

const STATUS_CLASS: Record<HospitalizationStatus, string> = {
  admitted: "border-primary/30 bg-primary/10 text-primary",
  discharged: "border-border bg-muted text-muted-foreground",
  cancelled: "border-destructive/30 bg-destructive/10 text-destructive",
};

function StatusBadge({ status }: { status: HospitalizationStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        STATUS_CLASS[status],
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function HospitalizationPanel({
  patientId,
  active,
  history,
  services,
  canManage,
  canCancel,
  redirectTo,
  invoiceHrefBase,
}: {
  patientId: string;
  active: ActiveHospitalization | null;
  history: HospitalizationRow[];
  services: ServiceRow[];
  canManage: boolean;
  canCancel: boolean;
  redirectTo: string;
  invoiceHrefBase?: string;
}) {
  const activeId = active?.hospitalization.id;
  const pastStays = history.filter((stay) => stay.id !== activeId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BedDouble className="text-primary size-4" />
          Hospitalisation &amp; séjour
        </CardTitle>
        <CardDescription>
          Admission, actes de soins facturés pendant le séjour et sortie avec hébergement.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {active ? (
          <div className="grid gap-4 rounded-lg border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="grid gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  Séjour en cours
                  <StatusBadge status={active.hospitalization.status} />
                </span>
                <span className="text-muted-foreground text-xs">
                  Admis le {formatDateTime(active.hospitalization.admitted_at)}
                  {active.hospitalization.ward ? ` · ${active.hospitalization.ward}` : ""}
                </span>
              </div>
              <span className="text-muted-foreground text-xs">
                Tarif journalier : {formatXof(active.hospitalization.daily_rate_xof)}
              </span>
            </div>

            <div className="grid gap-1 text-sm">
              <span className="text-muted-foreground text-xs">Motif</span>
              <span>{active.hospitalization.reason}</span>
              {active.hospitalization.notes ? (
                <span className="text-muted-foreground text-xs whitespace-pre-line">
                  {active.hospitalization.notes}
                </span>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="bg-muted/40 rounded-md border p-2.5">
                <p className="text-muted-foreground text-[11px]">Actes du séjour</p>
                <p className="text-sm font-semibold">{formatXof(active.totalChargesXof)}</p>
              </div>
              {active.invoice ? (
                <>
                  <div className="bg-muted/40 rounded-md border p-2.5">
                    <p className="text-muted-foreground text-[11px]">Facture provisoire</p>
                    <p className="text-sm font-semibold">{formatXof(active.invoice.total_xof)}</p>
                    <p className="text-muted-foreground mt-0.5 text-[11px]">
                      Payé {formatXof(active.invoice.amount_paid_xof)} · Reste{" "}
                      {formatXof(active.invoice.balance_xof)}
                    </p>
                  </div>
                  <div className="bg-muted/40 flex flex-col items-start justify-between gap-1 rounded-md border p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-muted-foreground text-[11px]">Facture</span>
                      <InvoiceStatusBadge status={active.invoice.status} />
                    </div>
                    <span className="text-xs font-medium">{active.invoice.invoice_number}</span>
                    {invoiceHrefBase ? (
                      <Button asChild size="sm" variant="outline" className="mt-1">
                        <Link href={`${invoiceHrefBase}/${active.invoice.id}`}>
                          <ReceiptText className="size-3.5" />
                          Ouvrir la facture
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>

            <div className="grid gap-2">
              <span className="flex items-center gap-2 text-sm font-medium">
                <ClipboardList className="text-primary size-4" />
                Actes facturés ({active.items.length})
              </span>
              {active.items.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucun acte ajouté pour l&apos;instant. L&apos;hébergement sera ajouté à la sortie.
                </p>
              ) : (
                <ul className="divide-y">
                  {active.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="grid min-w-0 gap-0.5">
                        <span className="truncate text-sm font-medium">{item.description}</span>
                        <span className="text-muted-foreground text-xs">
                          {item.quantity} × {formatXof(item.unit_price_xof)} ·{" "}
                          {formatDateTime(item.charged_at)}
                        </span>
                      </div>
                      <span className="text-sm font-medium">{formatXof(item.line_total_xof)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {canManage ? (
              services.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucun acte de soin actif. Configurez les prestations (perfusion, soins,
                  injection…) dans le catalogue des services.
                </p>
              ) : (
                <HospitalizationChargeForm
                  patientId={patientId}
                  hospitalizationId={active.hospitalization.id}
                  redirectTo={redirectTo}
                  services={services}
                />
              )
            ) : null}

            {canManage ? (
              <details className="rounded-lg border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  Enregistrer la sortie du patient
                </summary>
                <p className="text-muted-foreground mt-2 text-xs">
                  L&apos;hébergement est ajouté à la facture au tarif journalier de{" "}
                  {formatXof(active.hospitalization.daily_rate_xof)} par jour commencé.
                </p>
                <OfflineForm
                  operation="discharge_hospitalization"
                  label="Sortie d'hospitalisation"
                  className="mt-3 grid gap-3"
                >
                  <input type="hidden" name="patientId" value={patientId} />
                  <input type="hidden" name="hospitalizationId" value={active.hospitalization.id} />
                  <input type="hidden" name="redirectTo" value={redirectTo} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1">
                      <Label htmlFor={`discharged-at-${active.hospitalization.id}`}>
                        Date et heure de sortie
                      </Label>
                      <Input
                        id={`discharged-at-${active.hospitalization.id}`}
                        name="dischargedAt"
                        type="datetime-local"
                      />
                      <span className="text-muted-foreground text-[11px]">
                        Laisser vide pour enregistrer la sortie maintenant.
                      </span>
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor={`discharge-reason-${active.hospitalization.id}`}>
                        Motif de sortie (optionnel)
                      </Label>
                      <Input
                        id={`discharge-reason-${active.hospitalization.id}`}
                        name="dischargeReason"
                        maxLength={300}
                        placeholder="Ex. : amélioration clinique"
                      />
                    </div>
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor={`discharge-notes-${active.hospitalization.id}`}>
                      Notes de sortie (optionnel)
                    </Label>
                    <Textarea
                      id={`discharge-notes-${active.hospitalization.id}`}
                      name="notes"
                      rows={2}
                      maxLength={1000}
                    />
                  </div>
                  <div>
                    <SubmitButton size="sm" pendingLabel="Sortie…">
                      Valider la sortie
                    </SubmitButton>
                  </div>
                </OfflineForm>
              </details>
            ) : null}

            {canCancel ? (
              <details className="border-destructive/30 rounded-lg border p-3">
                <summary className="text-destructive cursor-pointer text-sm font-medium">
                  Annuler le séjour
                </summary>
                {active.invoice && active.invoice.amount_paid_xof > 0 ? (
                  <p className="text-muted-foreground mt-2 text-xs">
                    Des paiements ont déjà été encaissés sur ce séjour : remboursez-les depuis la
                    facture avant de pouvoir l&apos;annuler.
                  </p>
                ) : (
                  <OfflineForm
                    operation="cancel_hospitalization"
                    label="Annulation d'hospitalisation"
                    className="mt-3 grid gap-3"
                  >
                    <input type="hidden" name="patientId" value={patientId} />
                    <input type="hidden" name="hospitalizationId" value={active.hospitalization.id} />
                    <input type="hidden" name="redirectTo" value={redirectTo} />
                    <p className="text-muted-foreground text-xs">
                      Le séjour et sa facture provisoire seront annulés. Code PIN requis.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="grid gap-1">
                        <Label htmlFor={`cancel-reason-${active.hospitalization.id}`}>
                          Motif (optionnel)
                        </Label>
                        <Input
                          id={`cancel-reason-${active.hospitalization.id}`}
                          name="reason"
                          maxLength={300}
                        />
                      </div>
                      <div className="grid gap-1">
                        <Label htmlFor={`cancel-pin-${active.hospitalization.id}`}>
                          Code PIN
                        </Label>
                        <Input
                          id={`cancel-pin-${active.hospitalization.id}`}
                          name="pin"
                          type="password"
                          inputMode="numeric"
                          autoComplete="off"
                          minLength={4}
                          maxLength={6}
                          pattern="\d{4,6}"
                          required
                        />
                      </div>
                    </div>
                    <div>
                      <ConfirmSubmitButton
                        size="sm"
                        variant="destructive"
                        message="Annuler ce séjour et sa facture ?"
                        pendingLabel="Annulation…"
                      >
                        <Trash2 className="size-4" />
                        Annuler le séjour
                      </ConfirmSubmitButton>
                    </div>
                  </OfflineForm>
                )}
              </details>
            ) : null}
          </div>
        ) : canManage ? (
          <div className="grid gap-3 rounded-lg border p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <BedDouble className="text-primary size-4" />
              Admettre le patient en hospitalisation
            </div>
            <p className="text-muted-foreground text-xs">
              Une facture provisoire est créée automatiquement pour le séjour. Les actes de soins
              y sont ajoutés au fil du séjour.
            </p>
            <OfflineForm
              operation="admit_hospitalization"
              label="Admission en hospitalisation"
              className="grid gap-3"
            >
              <input type="hidden" name="patientId" value={patientId} />
              <input type="hidden" name="redirectTo" value={redirectTo} />
              <div className="grid gap-1">
                <Label htmlFor="stay-reason">Motif d&apos;hospitalisation</Label>
                <Input id="stay-reason" name="reason" maxLength={300} required />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1">
                  <Label htmlFor="stay-ward">Service / chambre (optionnel)</Label>
                  <Input id="stay-ward" name="ward" maxLength={120} />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="stay-daily-rate">Tarif journalier (FCFA)</Label>
                  <Input
                    id="stay-daily-rate"
                    name="dailyRateXof"
                    type="number"
                    min={0}
                    max={10000000}
                    step={500}
                    defaultValue={0}
                  />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="stay-admitted-at">Date d&apos;admission (optionnel)</Label>
                  <Input id="stay-admitted-at" name="admittedAt" type="datetime-local" />
                </div>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="stay-notes">Notes (optionnel)</Label>
                <Textarea id="stay-notes" name="notes" rows={2} maxLength={1000} />
              </div>
              <div>
                <SubmitButton size="sm" pendingLabel="Admission…">
                  <Plus className="size-4" />
                  Admettre le patient
                </SubmitButton>
              </div>
            </OfflineForm>
          </div>
        ) : null}

        {pastStays.length > 0 ? (
          <div className="grid gap-2">
            <span className="text-sm font-medium">Séjours précédents</span>
            <ul className="divide-y rounded-lg border">
              {pastStays.map((stay) => (
                <li
                  key={stay.id}
                  className="grid gap-1 p-3 first:rounded-t-lg last:rounded-b-lg"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">{stay.reason}</span>
                    <StatusBadge status={stay.status} />
                  </div>
                  <span className="text-muted-foreground text-xs">
                    {formatDateTime(stay.admitted_at)}
                    {stay.discharged_at
                      ? ` → ${formatDateTime(stay.discharged_at)}`
                      : stay.status === "cancelled"
                        ? ` · annulé le ${formatDate(stay.cancelled_at ?? stay.updated_at)}`
                        : ""}
                    {stay.ward ? ` · ${stay.ward}` : ""}
                  </span>
                  {stay.discharge_reason ? (
                    <span className="text-muted-foreground text-xs">
                      Sortie : {stay.discharge_reason}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
