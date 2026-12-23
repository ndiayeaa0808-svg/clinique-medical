import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import type { QueueTicketStatus } from "@/types/database";

function ActionButton({
  ticketId,
  redirectTo,
  status,
  label,
  variant = "outline",
}: {
  ticketId: string;
  redirectTo: string;
  status: QueueTicketStatus;
  label: string;
  variant?: "default" | "outline" | "destructive" | "secondary";
}) {
  return (
    <OfflineForm operation="set_queue_status" label={`Ticket : ${label}`}>
      <input type="hidden" name="ticketId" value={ticketId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>
        {label}
      </Button>
    </OfflineForm>
  );
}

export function QueueStatusActions({
  ticketId,
  status,
  redirectTo,
}: {
  ticketId: string;
  status: QueueTicketStatus;
  redirectTo: string;
}) {
  if (status === "waiting") {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton ticketId={ticketId} redirectTo={redirectTo} status="called" label="Appeler" variant="default" />
        <ActionButton ticketId={ticketId} redirectTo={redirectTo} status="no_show" label="Absent" variant="secondary" />
        <ActionButton ticketId={ticketId} redirectTo={redirectTo} status="cancelled" label="Annuler" variant="destructive" />
      </div>
    );
  }

  if (status === "called") {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton
          ticketId={ticketId}
          redirectTo={redirectTo}
          status="in_consultation"
          label="En consultation"
          variant="default"
        />
        <ActionButton ticketId={ticketId} redirectTo={redirectTo} status="no_show" label="Absent" variant="secondary" />
        <ActionButton ticketId={ticketId} redirectTo={redirectTo} status="cancelled" label="Annuler" variant="destructive" />
      </div>
    );
  }

  if (status === "in_consultation") {
    return (
      <div className="flex flex-wrap gap-2">
        <ActionButton ticketId={ticketId} redirectTo={redirectTo} status="completed" label="Terminer" variant="default" />
        <ActionButton ticketId={ticketId} redirectTo={redirectTo} status="cancelled" label="Annuler" variant="destructive" />
      </div>
    );
  }

  return null;
}
