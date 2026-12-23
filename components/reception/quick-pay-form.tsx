"use client";

import { useState } from "react";
import { CreditCard } from "lucide-react";

import { OfflineForm } from "@/components/shared/offline-form";
import {
  createServiceItemDraft,
  ServiceItemsEditor,
  serviceItemsTotal,
  type ServiceItemDraft,
  type ServiceOption,
} from "@/components/shared/service-items-editor";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatXof } from "@/lib/utils/format";

const PAYMENT_METHODS = [
  { value: "cash", label: "Espèces" },
  { value: "wave", label: "Wave" },
  { value: "orange_money", label: "Orange Money" },
  { value: "other", label: "Autre" },
];

export function QuickPayForm({
  patientId,
  services,
}: {
  patientId: string;
  services: ServiceOption[];
}) {
  const [items, setItems] = useState<ServiceItemDraft[]>([createServiceItemDraft()]);
  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const total = serviceItemsTotal(items);
  const amount = amountOverride ?? (total > 0 ? String(total) : "");

  function resetForm() {
    setItems([createServiceItemDraft()]);
    setAmountOverride(null);
    setFormVersion((version) => version + 1);
  }

  function handleItemsChange(nextItems: ServiceItemDraft[]) {
    setItems(nextItems);
    setAmountOverride(null);
  }

  if (services.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucune prestation active. Contactez l&apos;administrateur.
      </p>
    );
  }

  return (
    <OfflineForm
      key={formVersion}
      operation="quick_pay"
      label="Encaissement express"
      className="grid gap-3"
      onQueued={resetForm}
    >
      <input type="hidden" name="patientId" value={patientId} />

      <ServiceItemsEditor services={services} items={items} onChange={handleItemsChange} />

      <div className="bg-muted/40 flex items-center justify-between rounded-md border px-3 py-2 text-sm">
        <span className="text-muted-foreground">Total des prestations</span>
        <strong>{formatXof(total)}</strong>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="quickpay-amount">Montant encaissé (XOF) *</Label>
          <Input
            id="quickpay-amount"
            name="amountXof"
            type="number"
            min={1}
            max={total > 0 ? total : undefined}
            step={1}
            required
            value={amount}
            onChange={(event) => setAmountOverride(event.target.value)}
          />
          {amount !== String(total) && total > 0 ? (
            <p className="text-muted-foreground text-xs">
              Total prévu : {formatXof(total)} (paiement partiel possible)
            </p>
          ) : null}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="quickpay-method">Mode de paiement *</Label>
          <select
            id="quickpay-method"
            name="method"
            defaultValue="cash"
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
          >
            {PAYMENT_METHODS.map((method) => (
              <option key={method.value} value={method.value}>
                {method.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="quickpay-reference">Référence (optionnel)</Label>
        <Input id="quickpay-reference" name="reference" maxLength={120} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingLabel="Encaissement…">
          <CreditCard className="size-4" />
          Encaisser &amp; imprimer
        </SubmitButton>
        <p className="text-muted-foreground text-xs">
          Crée la facture avec toutes les prestations, encaisse le montant et ouvre le ticket
          thermique en une fois.
        </p>
      </div>
    </OfflineForm>
  );
}
