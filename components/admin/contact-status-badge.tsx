import { cn } from "@/lib/utils";
import type { ContactStatus } from "@/types/database";

const LABEL: Record<ContactStatus, string> = {
  new: "Nouveau",
  read: "Lu",
  replied: "Répondu",
  archived: "Archivé",
};

const CLASS: Record<ContactStatus, string> = {
  new: "border-primary/30 bg-primary/10 text-primary",
  read: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  replied: "border-success/30 bg-success/10 text-success",
  archived: "border-border bg-muted text-muted-foreground",
};

export function ContactStatusBadge({ status }: { status: ContactStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        CLASS[status],
      )}
    >
      {LABEL[status]}
    </span>
  );
}
