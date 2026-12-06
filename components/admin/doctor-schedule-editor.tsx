import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  deleteDoctorScheduleFormAction,
  saveDoctorScheduleFormAction,
} from "@/lib/actions/admin-doctors";
import { formatDate, formatTime, todayInDakar, WEEKDAY_LABELS } from "@/lib/utils/format";
import type { DoctorScheduleRow } from "@/types/database";

export function DoctorScheduleEditor({
  doctorId,
  schedules,
}: {
  doctorId: string;
  schedules: DoctorScheduleRow[];
}) {
  return (
    <div className="grid gap-5">
      {schedules.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aucune plage horaire active. Ajoutez-en une pour permettre la prise de rendez-vous.
        </p>
      ) : (
        <ul className="grid gap-2">
          {schedules.map((schedule) => (
            <li
              key={schedule.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
            >
              <div className="grid gap-0.5">
                <span className="font-medium">
                  {WEEKDAY_LABELS[schedule.day_of_week] ?? schedule.day_of_week}
                </span>
                <span className="text-muted-foreground text-xs">
                  {formatTime(schedule.start_time)} – {formatTime(schedule.end_time)}
                  {schedule.break_start && schedule.break_end
                    ? ` · pause ${formatTime(schedule.break_start)}–${formatTime(schedule.break_end)}`
                    : ""}
                  {` · créneaux de ${schedule.slot_minutes} min`}
                </span>
                <span className="text-muted-foreground text-xs">
                  À partir du {formatDate(schedule.effective_from)}
                </span>
              </div>
              <form action={deleteDoctorScheduleFormAction}>
                <input type="hidden" name="doctorId" value={doctorId} />
                <input type="hidden" name="scheduleId" value={schedule.id} />
                <Button type="submit" variant="ghost" size="icon" aria-label="Désactiver la plage">
                  <Trash2 className="size-4" />
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <form action={saveDoctorScheduleFormAction} className="grid gap-3 border-t pt-5">
        <input type="hidden" name="doctorId" value={doctorId} />
        <p className="text-sm font-medium">Ajouter une plage</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="grid gap-2">
            <Label htmlFor="dayOfWeek">Jour</Label>
            <select
              id="dayOfWeek"
              name="dayOfWeek"
              defaultValue="1"
              className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
            >
              {WEEKDAY_LABELS.map((label, index) => (
                <option key={label} value={index}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="startTime">Début</Label>
            <Input id="startTime" name="startTime" type="time" defaultValue="08:00" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="endTime">Fin</Label>
            <Input id="endTime" name="endTime" type="time" defaultValue="17:00" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="breakStart">Début pause (optionnel)</Label>
            <Input id="breakStart" name="breakStart" type="time" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="breakEnd">Fin pause (optionnel)</Label>
            <Input id="breakEnd" name="breakEnd" type="time" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="slotMinutes">Durée d&apos;un créneau (min)</Label>
            <Input
              id="slotMinutes"
              name="slotMinutes"
              type="number"
              min={5}
              max={240}
              step={5}
              defaultValue={30}
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="effectiveFrom">À partir du</Label>
            <Input
              id="effectiveFrom"
              name="effectiveFrom"
              type="date"
              defaultValue={todayInDakar()}
              required
            />
          </div>
        </div>
        <div>
          <Button type="submit" size="sm">
            <Plus className="size-4" />
            Ajouter la plage
          </Button>
        </div>
      </form>
    </div>
  );
}
