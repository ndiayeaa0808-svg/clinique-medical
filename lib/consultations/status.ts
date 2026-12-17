import type {
  ConsultationStatus,
  LabRequestPriority,
  LabRequestStatus,
  LeaveStatus,
  PrescriptionStatus,
} from "@/types/database";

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

export const PRESCRIPTION_STATUS_CLASS: Record<PrescriptionStatus, string> = {
  draft: "bg-warning/15 text-warning-foreground border-warning/30",
  issued: "bg-success/15 text-success border-success/30",
  cancelled: "bg-destructive/10 text-destructive border-destructive/20",
};

export const LAB_REQUEST_STATUS_LABEL: Record<LabRequestStatus, string> = {
  draft: "Brouillon",
  requested: "Transmise",
  collected: "Prélevée",
  in_progress: "En cours d'analyse",
  results_available: "Résultats disponibles",
  validated: "Résultats validés",
  cancelled: "Annulée",
};

export const LAB_REQUEST_STATUS_CLASS: Record<LabRequestStatus, string> = {
  draft: "bg-warning/15 text-warning-foreground border-warning/30",
  requested: "bg-primary/10 text-primary border-primary/20",
  collected: "bg-primary/10 text-primary border-primary/20",
  in_progress: "bg-warning/15 text-warning-foreground border-warning/30",
  results_available: "bg-success/15 text-success border-success/30",
  validated: "bg-success/15 text-success border-success/30",
  cancelled: "bg-destructive/10 text-destructive border-destructive/20",
};

export const LAB_REQUEST_PRIORITY_LABEL: Record<LabRequestPriority, string> = {
  normal: "Normale",
  urgent: "Urgente",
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
