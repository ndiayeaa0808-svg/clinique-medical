import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateServicePricingFormAction } from "@/lib/actions/admin-catalog";
import type { ServiceRow } from "@/types/database";

export function ServicePriceForm({
  service,
  redirectTo,
}: {
  service: Pick<ServiceRow, "id" | "price_xof">;
  redirectTo: string;
}) {
  return (
    <form action={updateServicePricingFormAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="serviceId" value={service.id} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <div className="grid gap-1">
        <label htmlFor={`price-${service.id}`} className="text-muted-foreground text-xs">
          Tarif (FCFA)
        </label>
        <Input
          id={`price-${service.id}`}
          name="priceXof"
          type="number"
          min={0}
          max={100000000}
          step={500}
          required
          defaultValue={service.price_xof}
          className="h-8 w-28"
        />
      </div>
      <Button type="submit" size="sm" variant="outline">
        <Save className="size-4" />
        Enregistrer
      </Button>
    </form>
  );
}
