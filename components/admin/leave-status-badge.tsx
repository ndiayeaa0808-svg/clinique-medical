import { LEAVE_STATUS_LABEL } from "@/lib/consultations/status";
import { cn } from "@/lib/utils";
import type { LeaveStatus } from "@/types/database";

const LEAVE_STATUS_CLASS: Record<LeaveStatus, string> = {
  pending: "bg-warning/15 text-warning-foreground border-warning/30",
  approved: "bg-success/15 text-success border-success/30",
  rejected: "bg-destructive/10 text-destructive border-destructive/20",
};

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        LEAVE_STATUS_CLASS[status],
      )}
    >
      {LEAVE_STATUS_LABEL[status]}
    </span>
  );
}
