"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock, Loader2 } from "lucide-react";

import { OfflineForm } from "@/components/shared/offline-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fetchAvailableSlotsAction } from "@/lib/actions/reception-slots";
import { formatIsoDateLong, formatSlotTime, formatXof, todayInDakar } from "@/lib/utils/format";

type Service = {
  id: string;
  name: string;
  price_xof: number;
  duration_minutes: number;
};

type Doctor = { id: string; name: string };

export function AppointmentExpress({
  patientId,
  services,
  doctors,
  doctorIdsByService,
  redirectTo,
}: {
  patientId: string;
  services: Service[];
  doctors: Doctor[];
  doctorIdsByService: Record<string, string[]>;
  redirectTo?: string;
}) {
  const [serviceId, setServiceId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState(todayInDakar());
  const [slots, setSlots] = useState<string[]>([]);
  const [slot, setSlot] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);

  const selectedService = services.find((service) => service.id === serviceId);
  const availableDoctors = serviceId
    ? doctors.filter((doctor) => (doctorIdsByService[serviceId] ?? []).includes(doctor.id))
    : [];

  function resetSelection() {
    setSlot("");
    setSlots([]);
    setError(null);
    setLoading(false);
  }

  function onServiceChange(value: string) {
    setServiceId(value);
    setDoctorId("");
    resetSelection();
  }

  function onDoctorChange(value: string) {
    setDoctorId(value);
    resetSelection();
  }

  function onDateChange(value: string) {
    setDate(value);
    resetSelection();
  }

  useEffect(() => {
    if (!serviceId || !date) {
      return;
    }

    let active = true;

    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setError(null);

      try {
        const result = await fetchAvailableSlotsAction({
          doctorId: doctorId || undefined,
          serviceId,
          date,
        });
        if (!active) return;
        if (result.error) {
          setError(result.error);
        } else {
          setSlots(result.slots);
        }
      } catch {
        if (active) {
          setError("Impossible de charger les créneaux.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [serviceId, doctorId, date]);

  if (services.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucune prestation active. Contactez l&apos;administrateur.
      </p>
    );
  }

  function resetForm() {
    setServiceId("");
    setDoctorId("");
    setDate(todayInDakar());
    resetSelection();
    setFormVersion((version) => version + 1);
  }

  return (
    <OfflineForm
      key={formVersion}
      operation="book_appointment"
      label="Rendez-vous"
      className="grid gap-4"
      onQueued={resetForm}
    >
      <input type="hidden" name="patientId" value={patientId} />
      <input
        type="hidden"
        name="redirectTo"
        value={redirectTo ?? `/reception/guichet/${patientId}`}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="rdv-service">Prestation *</Label>
          <select
            id="rdv-service"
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

        <div className="grid gap-1.5">
          <Label htmlFor="rdv-date">Date du rendez-vous *</Label>
          <input
            id="rdv-date"
            type="date"
            name="date"
            required
            value={date}
            min={todayInDakar()}
            onChange={(event) => onDateChange(event.target.value)}
            className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm"
          />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="rdv-doctor">Médecin (optionnel)</Label>
        <select
          id="rdv-doctor"
          name="doctorId"
          disabled={!serviceId}
          value={doctorId}
          onChange={(event) => onDoctorChange(event.target.value)}
          className="border-input h-9 rounded-md border bg-transparent px-3 text-sm disabled:opacity-50"
        >
          <option value="">Aucun médecin désigné — reçu par le premier médecin disponible</option>
          {availableDoctors.map((doctor) => (
            <option key={doctor.id} value={doctor.id}>
              {doctor.name}
            </option>
          ))}
        </select>
        {!serviceId ? (
          <p className="text-muted-foreground text-xs">Choisissez d&apos;abord une prestation.</p>
        ) : !doctorId ? (
          <p className="text-muted-foreground text-xs">
            Le rendez-vous apparaîtra dans l&apos;espace commun et sera pris en charge par le
            premier médecin disponible.
          </p>
        ) : null}
      </div>

      <div className="grid gap-2">
        <div className="flex items-center gap-2 text-sm">
          <CalendarDays className="text-muted-foreground size-4" />
          <span className="font-medium capitalize">{formatIsoDateLong(date)}</span>
        </div>

        {error ? <p className="text-destructive text-sm">{error}</p> : null}

        {loading ? (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" />
            Recherche des créneaux…
          </p>
        ) : null}

        {!loading && serviceId && date && slots.length === 0 && !error ? (
          <p className="text-muted-foreground text-sm">
            Aucun créneau disponible. Choisissez une autre date.
          </p>
        ) : null}

        {slots.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {slots.map((value) => (
              <label key={value} className="cursor-pointer">
                <input
                  type="radio"
                  name="startsAt"
                  value={value}
                  required
                  checked={slot === value}
                  onChange={() => setSlot(value)}
                  className="peer sr-only"
                />
                <span className="border-input hover:bg-accent peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:border-primary flex h-10 items-center justify-center rounded-md border text-sm font-medium transition-colors">
                  {formatSlotTime(value)}
                </span>
              </label>
            ))}
          </div>
        ) : null}
      </div>

      {selectedService ? (
        <p className="text-muted-foreground text-xs">
          {selectedService.name} · {formatXof(selectedService.price_xof)}
        </p>
      ) : null}

      <div className="grid gap-1.5">
        <Label htmlFor="rdv-reason">Motif (optionnel)</Label>
        <Textarea id="rdv-reason" name="reason" rows={2} maxLength={500} />
      </div>

      <div>
        <SubmitButton pendingLabel="Confirmation…" disabled={!slot}>
          <Clock className="size-4" />
          Confirmer le rendez-vous
        </SubmitButton>
      </div>
    </OfflineForm>
  );
}
