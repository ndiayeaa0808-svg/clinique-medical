import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ACTIVITY_PERIOD_OPTIONS,
  type ActivityPeriod,
} from "@/lib/services/admin-stats";

export function ActivityPeriodControls({
  period,
  selectedDate,
  basePath,
}: {
  period: ActivityPeriod;
  selectedDate: string;
  basePath: string;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-wrap items-center gap-1">
        {ACTIVITY_PERIOD_OPTIONS.map((option) => (
          <Button
            key={option.value}
            asChild
            size="sm"
            variant={period === option.value ? "default" : "outline"}
          >
            <Link href={`${basePath}?periode=${option.param}&date=${selectedDate}`}>
              {option.label}
            </Link>
          </Button>
        ))}
      </div>
      <form method="get" action={basePath} className="flex flex-wrap items-end gap-2">
        <input
          type="hidden"
          name="periode"
          value={ACTIVITY_PERIOD_OPTIONS.find((option) => option.value === period)?.param}
        />
        <div className="grid gap-1">
          <Label htmlFor="activity-date" className="text-xs">
            Date
          </Label>
          <Input id="activity-date" type="date" name="date" defaultValue={selectedDate} />
        </div>
        <Button type="submit" variant="outline" size="sm">
          Filtrer
        </Button>
      </form>
    </div>
  );
}
