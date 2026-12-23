"use client";

import { useState } from "react";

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

export function InvoiceCreateForm({
  patientId,
  services,
}: {
  patientId: string;
  services: ServiceOption[];
}) {
  const [items, setItems] = useState<ServiceItemDraft[]>([createServiceItemDraft()]);
  const [discount, setDiscount] = useState("0");
  const [formVersion, setFormVersion] = useState(0);
  const total = serviceItemsTotal(items);
  const discountValue = Math.max(0, Number(discount) || 0);
  const net = Math.max(0, total - discountValue);

  function resetForm() {
    setItems([createServiceItemDraft()]);
    setDiscount("0");
    setFormVersion((version) => version + 1);
  }

  return (
    <OfflineForm
      key={formVersion}
      operation="create_invoice"
      label="Création de facture"
      className="grid gap-4"
      onQueued={resetForm}
    >
      <input type="hidden" name="patientId" value={patientId} />

      <ServiceItemsEditor
        services={services}
        items={items}
        onChange={setItems}
        addLabel="Ajouter une prestation"
      />

      <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
        <span className="text-muted-foreground">
          Sous-total : {formatXof(total)} · Remise : {formatXof(discountValue)}
        </span>
        <strong>Total : {formatXof(net)}</strong>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="discountXof">Remise (XOF)</Label>
          <Input
            id="discountXof"
            name="discountXof"
            type="number"
            min={0}
            max={total}
            step={1}
            value={discount}
            onChange={(event) => setDiscount(event.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="dueDays">Échéance</Label>
          <select
            id="dueDays"
            name="dueDays"
            defaultValue="0"
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
          >
            <option value="0">Immédiate</option>
            <option value="7">7 jours</option>
            <option value="15">15 jours</option>
            <option value="30">30 jours</option>
          </select>
        </div>
      </div>

      <div>
        <SubmitButton pendingLabel="Création…">Créer la facture</SubmitButton>
      </div>
    </OfflineForm>
  );
}
