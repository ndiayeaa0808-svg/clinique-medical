import { Button } from "@/components/ui/button";
import { receptionUpdateAppointmentStatusFormAction } from "@/lib/actions/reception";
import type { AppointmentStatus } from "@/types/database";

function ActionButton({
  appointmentId,
  redirectTo,
  status,
  label,
  variant = "outline",
}: {
  appointmentId: string;
  redirectTo: string;
  status: "confirmed" | "checked_in" | "cancelled" | "no_show";
  label: string;
  variant?: "default" | "outline" | "destructive" | "secondary";
}) {
  return (
    <form action={receptionUpdateAppointmentStatusFormAction}>
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>
        {label}
      </Button>
    </form>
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
        />
      </div>
    );
  }

  return <span className="text-muted-foreground text-xs">Aucune action</span>;
}
