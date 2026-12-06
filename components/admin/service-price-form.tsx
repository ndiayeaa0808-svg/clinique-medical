import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateServicePricingFormAction } from "@/lib/actions/admin-catalog";
import type { ServiceRow } from "@/types/database";

export function ServicePriceForm({
  service,
  redirectTo,
}: {
  service: Pick<ServiceRow, "id" | "price_xof" | "duration_minutes">;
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
      <div className="grid gap-1">
        <label htmlFor={`duration-${service.id}`} className="text-muted-foreground text-xs">
          Durée (min)
        </label>
        <Input
          id={`duration-${service.id}`}
          name="durationMinutes"
          type="number"
          min={5}
          max={480}
          step={5}
          required
          defaultValue={service.duration_minutes}
          className="h-8 w-20"
        />
      </div>
      <Button type="submit" size="sm" variant="outline">
        <Save className="size-4" />
        Enregistrer
      </Button>
    </form>
  );
}
