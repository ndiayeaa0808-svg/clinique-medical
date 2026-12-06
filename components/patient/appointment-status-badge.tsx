import {
  APPOINTMENT_STATUS_CLASS,
  APPOINTMENT_STATUS_LABEL,
} from "@/lib/appointments/status";
import { cn } from "@/lib/utils";
import type { AppointmentStatus } from "@/types/database";

export function AppointmentStatusBadge({
  status,
  className,
}: {
  status: AppointmentStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        APPOINTMENT_STATUS_CLASS[status],
        className,
      )}
    >
      {APPOINTMENT_STATUS_LABEL[status]}
    </span>
  );
}
