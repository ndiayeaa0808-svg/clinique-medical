import { cn } from "@/lib/utils";
import type { QueueTicketStatus } from "@/types/database";

export const QUEUE_STATUS_LABEL: Record<QueueTicketStatus, string> = {
  waiting: "En attente",
  called: "Appelé",
  in_consultation: "En consultation",
  completed: "Terminé",
  cancelled: "Annulé",
  no_show: "Absent",
};

const QUEUE_STATUS_CLASS: Record<QueueTicketStatus, string> = {
  waiting: "border-amber-500/30 bg-amber-500/10 text-amber-700",
  called: "border-primary/30 bg-primary/10 text-primary",
  in_consultation: "border-sky-500/30 bg-sky-500/10 text-sky-700",
  completed: "border-success/30 bg-success/10 text-success",
  cancelled: "border-muted-foreground/30 bg-muted text-muted-foreground",
  no_show: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function QueueStatusBadge({ status }: { status: QueueTicketStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        QUEUE_STATUS_CLASS[status],
      )}
    >
      {QUEUE_STATUS_LABEL[status]}
    </span>
  );
}
