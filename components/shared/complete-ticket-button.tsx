import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { completeQueueTicketFormAction } from "@/lib/actions/queue";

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
    <form action={completeQueueTicketFormAction}>
      <input type="hidden" name="ticketId" value={ticketId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <Button type="submit" size="sm">
        <Check className="size-4" />
        {label}
      </Button>
    </form>
  );
}
