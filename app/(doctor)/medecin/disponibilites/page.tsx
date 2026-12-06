import type { Metadata } from "next";
import { CalendarClock, Clock, Plus, Trash2, Ban } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addBlockedSlotFormAction,
  deleteBlockedSlotFormAction,
  deleteScheduleFormAction,
  saveScheduleFormAction,
} from "@/lib/actions/doctor";
import { requireRole } from "@/lib/auth/session";
import {
  getCurrentDoctor,
  getDoctorBlockedSlots,
  getDoctorSchedules,
} from "@/lib/services/doctor";
import { formatDate, formatSlotTime, formatTime, todayInDakar, WEEKDAY_LABELS } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Disponibilités",
};

type SearchParams = { erreur?: string; enregistre?: string };

export default async function DoctorAvailabilityPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRole("doctor");
  const doctor = await getCurrentDoctor();
  const query = await searchParams;

  if (!doctor) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Profil médecin incomplet</CardTitle>
          <CardDescription>Contactez l&apos;administration pour activer votre profil.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const [schedules, blockedSlots] = await Promise.all([
    getDoctorSchedules(doctor.id),
    getDoctorBlockedSlots(doctor.id),
  ]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Clock className="text-primary size-5" />
          Disponibilités
        </h1>
        <p className="text-muted-foreground text-sm">
          Définissez vos plages de consultation et bloquez des créneaux ponctuels.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.enregistre ? (
        <FormAlert variant="success" message="La disponibilité a été enregistrée." />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="text-primary size-4" />
            Plages horaires
          </CardTitle>
          <CardDescription>
            Utilisées pour calculer les créneaux proposés aux patients.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          {schedules.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucune plage horaire. Ajoutez-en une ci-dessous.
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
                  <form action={deleteScheduleFormAction}>
                    <input type="hidden" name="scheduleId" value={schedule.id} />
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon"
                      aria-label="Désactiver la plage"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <form action={saveScheduleFormAction} className="grid gap-3 border-t pt-5">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Ban className="text-primary size-4" />
            Créneaux bloqués
          </CardTitle>
          <CardDescription>Bloquez une période ponctuelle (réunion, urgence…).</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          {blockedSlots.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun créneau bloqué à venir.</p>
          ) : (
            <ul className="grid gap-2">
              {blockedSlots.map((slot) => (
                <li
                  key={slot.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <div className="grid gap-0.5">
                    <span className="font-medium">
                      {formatDate(slot.start_at)} · {formatSlotTime(slot.start_at)}–
                      {formatSlotTime(slot.end_at)}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {slot.reason ?? "Sans motif"}
                    </span>
                  </div>
                  <form action={deleteBlockedSlotFormAction}>
                    <input type="hidden" name="slotId" value={slot.id} />
                    <Button type="submit" variant="ghost" size="icon" aria-label="Supprimer le blocage">
                      <Trash2 className="size-4" />
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <form action={addBlockedSlotFormAction} className="grid gap-3 border-t pt-5">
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
        </CardContent>
      </Card>
    </div>
  );
}
