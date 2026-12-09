"use client";

import { useState } from "react";
import { CreditCard } from "lucide-react";

import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { quickPayFormAction } from "@/lib/actions/billing";
import { formatXof } from "@/lib/utils/format";

type Service = { id: string; name: string; price_xof: number };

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
  services: Service[];
}) {
  const [serviceId, setServiceId] = useState("");
  const [amount, setAmount] = useState("");

  const selected = services.find((service) => service.id === serviceId);

  function onServiceChange(value: string) {
    setServiceId(value);
    const service = services.find((item) => item.id === value);
    setAmount(service ? String(service.price_xof) : "");
  }

  if (services.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucune prestation active. Contactez l&apos;administrateur.
      </p>
    );
  }

  return (
    <form action={quickPayFormAction} className="grid gap-3">
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="quantity" value="1" />

      <div className="grid gap-1.5">
        <Label htmlFor="quickpay-service">Prestation *</Label>
        <select
          id="quickpay-service"
          name="serviceId"
          required
          value={serviceId}
          onChange={(event) => onServiceChange(event.target.value)}
          className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
        >
          <option value="" disabled>
            Choisir une prestation
          </option>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name} — {formatXof(service.price_xof)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="quickpay-amount">Montant (XOF) *</Label>
          <Input
            id="quickpay-amount"
            name="amountXof"
            type="number"
            min={1}
            step={1}
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
          {selected && amount !== String(selected.price_xof) ? (
            <p className="text-muted-foreground text-xs">
              Tarif prévu : {formatXof(selected.price_xof)} (paiement partiel possible)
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
          Crée la facture, encaisse le montant et ouvre le ticket thermique en une fois.
        </p>
      </div>
    </form>
  );
}
