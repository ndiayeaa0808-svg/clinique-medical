import type { AppointmentStatus } from "@/types/database";

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  pending: "À confirmer",
  confirmed: "Confirmé",
  checked_in: "Arrivé",
  in_consultation: "En consultation",
  completed: "Terminé",
  cancelled: "Annulé",
  no_show: "Absent",
};

export const APPOINTMENT_STATUS_CLASS: Record<AppointmentStatus, string> = {
  pending: "bg-warning/15 text-warning-foreground border-warning/30",
  confirmed: "bg-primary/10 text-primary border-primary/20",
  checked_in: "bg-primary/10 text-primary border-primary/20",
  in_consultation: "bg-primary/10 text-primary border-primary/20",
  completed: "bg-success/15 text-success border-success/30",
  cancelled: "bg-destructive/10 text-destructive border-destructive/20",
  no_show: "bg-muted text-muted-foreground border-border",
};

export function isCancellableStatus(status: AppointmentStatus): boolean {
  return status === "pending" || status === "confirmed";
}

export function isUpcomingStatus(status: AppointmentStatus): boolean {
  return status === "pending" || status === "confirmed" || status === "checked_in";
}
