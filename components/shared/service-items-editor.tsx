"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatXof } from "@/lib/utils/format";

export type ServiceOption = {
  id: string;
  name: string;
  price_xof: number;
};

export type ServiceItemDraft = {
  key: string;
  serviceId: string;
  quantity: string;
  unitPriceXof: string;
};

let draftCounter = 0;

export function createServiceItemDraft(serviceId = ""): ServiceItemDraft {
  draftCounter += 1;
  return {
    key: `service-item-${Date.now()}-${draftCounter}`,
    serviceId,
    quantity: "1",
    unitPriceXof: "",
  };
}

export function selectedServiceForItem(item: ServiceItemDraft, services: ServiceOption[]) {
  return item.serviceId ? services.find((service) => service.id === item.serviceId) ?? null : null;
}

export function serviceItemsTotal(items: ServiceItemDraft[]): number {
  return items.reduce((sum, item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPriceXof);
    if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) {
      return sum;
    }
    return sum + Math.max(0, Math.trunc(quantity)) * Math.max(0, Math.trunc(unitPrice));
  }, 0);
}

export function ServiceItemsEditor({
  services,
  items,
  onChange,
  optional = false,
  addLabel = "Ajouter une prestation",
}: {
  services: ServiceOption[];
  items: ServiceItemDraft[];
  onChange: (items: ServiceItemDraft[]) => void;
  optional?: boolean;
  addLabel?: string;
}) {
  const idPrefix = useId();

  function updateItem(key: string, patch: Partial<ServiceItemDraft>) {
    onChange(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function handleServiceChange(item: ServiceItemDraft, serviceId: string) {
    const service = services.find((candidate) => candidate.id === serviceId);
    updateItem(item.key, {
      serviceId,
      unitPriceXof: service ? String(service.price_xof) : "",
    });
  }

  function addItem() {
    onChange([...items, createServiceItemDraft()]);
  }

  function removeItem(key: string) {
    if (items.length <= 1) {
      return;
    }
    onChange(items.filter((item) => item.key !== key));
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        {items.map((item, index) => {
          const service = selectedServiceForItem(item, services);
          const quantity = Number(item.quantity);
          const unitPrice = Number(item.unitPriceXof);
          const lineTotal =
            Number.isFinite(quantity) && Number.isFinite(unitPrice)
              ? Math.max(0, Math.trunc(quantity)) * Math.max(0, Math.trunc(unitPrice))
              : 0;

          return (
            <div
              key={item.key}
              className="bg-muted/30 grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1.6fr)_5rem_8rem_auto] sm:items-end"
            >
              <div className="grid gap-1.5">
                <Label htmlFor={`${idPrefix}-service-${item.key}`}>Prestation</Label>
                <select
                  id={`${idPrefix}-service-${item.key}`}
                  name="serviceId"
                  value={item.serviceId}
                  required={!optional}
                  onChange={(event) => handleServiceChange(item, event.target.value)}
                  className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                >
                  <option value="" disabled={!optional}>
                    {optional ? "Aucune prestation" : "Choisir une prestation"}
                  </option>
                  {services.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.name} — {formatXof(candidate.price_xof)}
                    </option>
                  ))}
                </select>
                {service ? (
                  <span className="text-muted-foreground text-[11px]">
                    Tarif catalogue : {formatXof(service.price_xof)} — modifiable ci-contre
                  </span>
                ) : null}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`${idPrefix}-quantity-${item.key}`}>Qté</Label>
                <Input
                  id={`${idPrefix}-quantity-${item.key}`}
                  name="quantity"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  required
                  value={item.quantity}
                  onChange={(event) => updateItem(item.key, { quantity: event.target.value })}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`${idPrefix}-price-${item.key}`}>Prix unitaire</Label>
                <Input
                  id={`${idPrefix}-price-${item.key}`}
                  name="unitPriceXof"
                  type="number"
                  min={0}
                  max={10_000_000}
                  step={1}
                  required={!optional || Boolean(item.serviceId)}
                  placeholder="FCFA"
                  value={item.unitPriceXof}
                  onChange={(event) => updateItem(item.key, { unitPriceXof: event.target.value })}
                />
              </div>

              <div className="flex items-end justify-between gap-2 sm:flex-col sm:items-end">
                <span className="text-sm font-medium tabular-nums">{formatXof(lineTotal)}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={items.length <= 1}
                  onClick={() => removeItem(item.key)}
                  aria-label={`Retirer la prestation ${index + 1}`}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={addItem}
          disabled={items.length >= 30}
        >
          <Plus className="size-4" />
          {addLabel}
        </Button>
        {items.length > 1 ? (
          <span className="text-muted-foreground text-xs">
            {items.length} prestations · total {formatXof(serviceItemsTotal(items))}
          </span>
        ) : null}
      </div>
    </div>
  );
}
