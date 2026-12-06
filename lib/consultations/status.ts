import type { ConsultationStatus, LeaveStatus, PrescriptionStatus } from "@/types/database";

export const CONSULTATION_STATUS_LABEL: Record<ConsultationStatus, string> = {
  draft: "Brouillon",
  finalized: "Finalisée",
  amended: "Amendée",
};

export const CONSULTATION_STATUS_CLASS: Record<ConsultationStatus, string> = {
  draft: "bg-warning/15 text-warning-foreground border-warning/30",
  finalized: "bg-success/15 text-success border-success/30",
  amended: "bg-primary/10 text-primary border-primary/20",
};

export const PRESCRIPTION_STATUS_LABEL: Record<PrescriptionStatus, string> = {
  draft: "Brouillon",
  issued: "Émise",
  cancelled: "Annulée",
};

export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  pending: "En attente",
  approved: "Approuvé",
  rejected: "Refusé",
};

export const LEAVE_TYPE_LABEL: Record<string, string> = {
  leave: "Congé",
  absence: "Absence",
  training: "Formation",
};
