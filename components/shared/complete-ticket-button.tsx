import { Check } from "lucide-react";

import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";

export function CompleteTicketButton({
  ticketId,
  redirectTo,
  label = "Terminer",
}: {
  ticketId: string;
  redirectTo: string;
  label?: string;
}) {
  return (
    <OfflineForm operation="complete_queue_ticket" label="Clôture du ticket">
      <input type="hidden" name="ticketId" value={ticketId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <Button type="submit" size="sm">
        <Check className="size-4" />
        {label}
      </Button>
    </OfflineForm>
  );
}
