/**
 * Catalogue des actions rejouables hors ligne.
 *
 * Les 22 opérations historiques de la réception sont conservées à l'identique.
 * Les opérations médicales (médecin, laboratoire, hospitalisation) et
 * administratives (facturation, dépenses, paramètres, personnel, catalogues)
 * ont été ajoutées avec la même mécanique de file persistante et idempotente.
 */
export const OFFLINE_OPERATIONS = [
  // Réception (historique)
  "issue_queue_ticket",
  "set_queue_status",
  "complete_queue_ticket",
  "guichet_check_in",
  "create_patient",
  "book_appointment",
  "update_appointment_status",
  "quick_pay",
  "create_invoice",
  "pay_invoice_balance",
  "record_payment",
  "cancel_invoice",
  "update_invoice",
  "cancel_cash_receipt",
  "archive_patient",
  "log_appointment_reminder",
  "record_lab_results",
  "update_lab_request_status",
  "admit_hospitalization",
  "add_hospitalization_charge",
  "discharge_hospitalization",
  "cancel_hospitalization",
  "sync_hospitalization",
  // Médecin / dossier médical
  "doctor_update_appointment_status",
  "take_appointment_charge",
  "transfer_appointment_charge",
  "start_consultation",
  "start_direct_consultation",
  "save_consultation",
  "finalize_consultation",
  "amend_consultation",
  "add_diagnosis",
  "delete_diagnosis",
  "save_medical_record",
  "add_allergy",
  "delete_allergy",
  "record_hospitalization",
  // Ordonnances et analyses
  "save_prescription_draft",
  "issue_prescription",
  "cancel_prescription",
  "save_lab_request_draft",
  "submit_lab_request",
  "create_direct_prescription",
  "create_direct_lab_request",
  // Administration
  "create_expense",
  "delete_expense",
  "update_clinic_settings",
  "update_clinic_hour",
  "create_service",
  "update_service",
  "update_service_pricing",
  "delete_service",
  "create_specialty",
  "update_specialty",
  "delete_specialty",
  "save_medication_catalog",
  "save_lab_exam_catalog",
  "create_doctor",
  "update_doctor",
  "decide_leave",
  "save_doctor_schedule",
  "delete_doctor_schedule",
  "add_doctor_blocked_slot",
  "delete_doctor_blocked_slot",
  "set_user_role",
  "set_user_status",
  "set_user_permission",
] as const;

export type OfflineOperation = (typeof OFFLINE_OPERATIONS)[number];

/** Alias de compatibilité avec le code et les tests existants. */
export const OFFLINE_RECEPTION_OPERATIONS = OFFLINE_OPERATIONS;
export type OfflineReceptionOperation = OfflineOperation;

export function isOfflineOperation(value: unknown): value is OfflineOperation {
  return (
    typeof value === "string" && (OFFLINE_OPERATIONS as readonly string[]).includes(value)
  );
}

/** Alias de compatibilité. */
export const isOfflineReceptionOperation = isOfflineOperation;

export const OFFLINE_OPERATION_LABELS: Record<OfflineOperation, string> = {
  issue_queue_ticket: "Ticket d'accueil",
  set_queue_status: "Statut du ticket",
  complete_queue_ticket: "Clôture du ticket",
  guichet_check_in: "Enregistrement de l'arrivant",
  create_patient: "Dossier patient",
  book_appointment: "Rendez-vous",
  update_appointment_status: "Statut du rendez-vous",
  quick_pay: "Encaissement express",
  create_invoice: "Facture",
  pay_invoice_balance: "Encaissement du solde",
  record_payment: "Paiement",
  cancel_invoice: "Annulation de facture",
  update_invoice: "Modification de facture",
  cancel_cash_receipt: "Annulation de reçu",
  archive_patient: "Archivage du patient",
  log_appointment_reminder: "Journalisation du rappel",
  record_lab_results: "Résultats d'analyses",
  update_lab_request_status: "Statut de la demande d'analyses",
  admit_hospitalization: "Admission en hospitalisation",
  add_hospitalization_charge: "Actes d'hospitalisation",
  discharge_hospitalization: "Sortie d'hospitalisation",
  cancel_hospitalization: "Annulation d'hospitalisation",
  sync_hospitalization: "Séjour d'hospitalisation",
  doctor_update_appointment_status: "Statut du rendez-vous (médecin)",
  take_appointment_charge: "Prise en charge d'un rendez-vous",
  transfer_appointment_charge: "Transfert de prise en charge",
  start_consultation: "Démarrage de consultation",
  start_direct_consultation: "Consultation directe",
  save_consultation: "Compte rendu de consultation",
  finalize_consultation: "Finalisation de consultation",
  amend_consultation: "Amendement de consultation",
  add_diagnosis: "Diagnostic",
  delete_diagnosis: "Suppression de diagnostic",
  save_medical_record: "Dossier médical",
  add_allergy: "Allergie",
  delete_allergy: "Suppression d'allergie",
  record_hospitalization: "Hospitalisation (dossier patient)",
  save_prescription_draft: "Brouillon d'ordonnance",
  issue_prescription: "Émission d'ordonnance",
  cancel_prescription: "Annulation d'ordonnance",
  save_lab_request_draft: "Brouillon de demande d'analyses",
  submit_lab_request: "Transmission de demande d'analyses",
  create_direct_prescription: "Ordonnance directe",
  create_direct_lab_request: "Demande d'analyses directe",
  create_expense: "Dépense",
  delete_expense: "Suppression de dépense",
  update_clinic_settings: "Paramètres de la clinique",
  update_clinic_hour: "Horaires de la clinique",
  create_service: "Service",
  update_service: "Modification de service",
  update_service_pricing: "Tarification de service",
  delete_service: "Suppression de service",
  create_specialty: "Spécialité",
  update_specialty: "Modification de spécialité",
  delete_specialty: "Suppression de spécialité",
  save_medication_catalog: "Catalogue des médicaments",
  save_lab_exam_catalog: "Catalogue des examens",
  create_doctor: "Création de médecin",
  update_doctor: "Modification de médecin",
  decide_leave: "Décision de congé",
  save_doctor_schedule: "Horaire médecin",
  delete_doctor_schedule: "Suppression d'horaire médecin",
  add_doctor_blocked_slot: "Indisponibilité médecin",
  delete_doctor_blocked_slot: "Suppression d'indisponibilité",
  set_user_role: "Rôle utilisateur",
  set_user_status: "Statut utilisateur",
  set_user_permission: "Permission utilisateur",
};

/** Alias de compatibilité. */
export const OFFLINE_RECEPTION_OPERATION_LABELS = OFFLINE_OPERATION_LABELS;
