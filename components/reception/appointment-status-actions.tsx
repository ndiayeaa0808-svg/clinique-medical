import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AppointmentStatus } from "@/types/database";

function ActionButton({
  appointmentId,
  redirectTo,
  status,
  label,
  variant = "outline",
  requirePin = false,
}: {
  appointmentId: string;
  redirectTo: string;
  status: "confirmed" | "checked_in" | "cancelled" | "no_show";
  label: string;
  variant?: "default" | "outline" | "destructive" | "secondary";
  requirePin?: boolean;
}) {
  return (
    <OfflineForm
      operation="update_appointment_status"
      label={`Rendez-vous : ${label}`}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <input type="hidden" name="status" value={status} />
      {requirePin ? (
        <Input
          type="password"
          name="pin"
          inputMode="numeric"
          autoComplete="off"
          required
          placeholder="PIN"
          aria-label="Code PIN de sécurité pour annuler le rendez-vous"
          className="h-8 w-20"
        />
      ) : null}
      <Button type="submit" size="sm" variant={variant}>
        {label}
      </Button>
    </OfflineForm>
  );
}

export function ReceptionStatusActions({
  appointmentId,
  status,
  redirectTo,
}: {
  appointmentId: string;
  status: AppointmentStatus;
  redirectTo: string;
}) {
  if (status === "pending") {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton
          appointmentId={appointmentId}
          redirectTo={redirectTo}
          status="confirmed"
          label="Confirmer"
          variant="default"
        />
        <ActionButton
          appointmentId={appointmentId}
          redirectTo={redirectTo}
          status="cancelled"
          label="Annuler"
          variant="destructive"
          requirePin
        />
      </div>
    );
  }

  if (status === "confirmed") {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton
          appointmentId={appointmentId}
          redirectTo={redirectTo}
          status="checked_in"
          label="Marquer arrivé"
          variant="default"
        />
        <ActionButton
          appointmentId={appointmentId}
          redirectTo={redirectTo}
          status="no_show"
          label="Absent"
          variant="secondary"
        />
        <ActionButton
          appointmentId={appointmentId}
          redirectTo={redirectTo}
          status="cancelled"
          label="Annuler"
          variant="destructive"
          requirePin
        />
      </div>
    );
  }

  if (status === "checked_in") {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton
          appointmentId={appointmentId}
          redirectTo={redirectTo}
          status="no_show"
          label="Absent"
          variant="secondary"
        />
        <ActionButton
          appointmentId={appointmentId}
          redirectTo={redirectTo}
          status="cancelled"
          label="Annuler"
          variant="destructive"
          requirePin
        />
      </div>
    );
  }

  return <span className="text-muted-foreground text-xs">Aucune action</span>;
}
