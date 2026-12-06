import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateClinicHourFormAction } from "@/lib/actions/admin-settings";
import { formatTime, WEEKDAY_LABELS } from "@/lib/utils/format";
import type { ClinicHourRow } from "@/types/database";

const SELECT_CLASS =
  "border-input h-8 rounded-md border bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function ClinicHourForm({ dayOfWeek, hour }: { dayOfWeek: number; hour?: ClinicHourRow }) {
  return (
    <form
      action={updateClinicHourFormAction}
      className="flex flex-wrap items-end gap-2 rounded-md border p-3"
    >
      <input type="hidden" name="dayOfWeek" value={dayOfWeek} />
      <div className="grid min-w-28 gap-1">
        <span className="text-xs font-medium">
          {WEEKDAY_LABELS[dayOfWeek] ?? `Jour ${dayOfWeek}`}
        </span>
        <select
          name="isClosed"
          defaultValue={hour?.is_closed ? "true" : "false"}
          aria-label={`Statut de ${WEEKDAY_LABELS[dayOfWeek] ?? dayOfWeek}`}
          className={SELECT_CLASS}
        >
          <option value="false">Ouvert</option>
          <option value="true">Fermé</option>
        </select>
      </div>
      <div className="grid gap-1">
        <label htmlFor={`open-${dayOfWeek}`} className="text-muted-foreground text-xs">
          Ouverture
        </label>
        <Input
          id={`open-${dayOfWeek}`}
          name="openTime"
          type="time"
          required
          defaultValue={formatTime(hour?.open_time ?? "08:00")}
          className="h-8 w-32"
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor={`close-${dayOfWeek}`} className="text-muted-foreground text-xs">
          Fermeture
        </label>
        <Input
          id={`close-${dayOfWeek}`}
          name="closeTime"
          type="time"
          required
          defaultValue={formatTime(hour?.close_time ?? "17:00")}
          className="h-8 w-32"
        />
      </div>
      <Button type="submit" size="sm" variant="outline">
        <Save className="size-4" />
        Enregistrer
      </Button>
    </form>
  );
}
