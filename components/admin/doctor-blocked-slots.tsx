import { Ban, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addDoctorBlockedSlotFormAction,
  deleteDoctorBlockedSlotFormAction,
} from "@/lib/actions/admin-doctors";
import { formatDate, formatSlotTime } from "@/lib/utils/format";
import type { BlockedSlotRow } from "@/types/database";

export function DoctorBlockedSlots({
  doctorId,
  slots,
}: {
  doctorId: string;
  slots: BlockedSlotRow[];
}) {
  return (
    <div className="grid gap-5">
      {slots.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aucun créneau bloqué à venir.</p>
      ) : (
        <ul className="grid gap-2">
          {slots.map((slot) => (
            <li
              key={slot.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
            >
              <div className="grid gap-0.5">
                <span className="font-medium">
                  {formatDate(slot.start_at)} · {formatSlotTime(slot.start_at)}–
                  {formatSlotTime(slot.end_at)}
                </span>
                <span className="text-muted-foreground text-xs">{slot.reason ?? "Sans motif"}</span>
              </div>
              <form action={deleteDoctorBlockedSlotFormAction}>
                <input type="hidden" name="doctorId" value={doctorId} />
                <input type="hidden" name="slotId" value={slot.id} />
                <Button type="submit" variant="ghost" size="icon" aria-label="Supprimer le blocage">
                  <Trash2 className="size-4" />
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form action={addDoctorBlockedSlotFormAction} className="grid gap-3 border-t pt-5">
        <input type="hidden" name="doctorId" value={doctorId} />
        <p className="text-sm font-medium">Bloquer une période</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="grid gap-2">
            <Label htmlFor="startAt">Début</Label>
            <Input id="startAt" name="startAt" type="datetime-local" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="endAt">Fin</Label>
            <Input id="endAt" name="endAt" type="datetime-local" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="reason">Motif</Label>
            <Input id="reason" name="reason" maxLength={500} />
          </div>
        </div>
        <div>
          <Button type="submit" size="sm">
            <Ban className="size-4" />
            Bloquer
          </Button>
        </div>
      </form>
    </div>
  );
}
