import { cn } from "@/lib/utils";
import type { ContentStatus } from "@/types/database";

const LABEL: Record<ContentStatus, string> = {
  draft: "Brouillon",
  published: "Publié",
  archived: "Archivé",
};

const CLASS: Record<ContentStatus, string> = {
  draft: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  published: "border-success/30 bg-success/10 text-success",
  archived: "border-border bg-muted text-muted-foreground",
};

export function ContentStatusBadge({ status }: { status: ContentStatus }) {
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
