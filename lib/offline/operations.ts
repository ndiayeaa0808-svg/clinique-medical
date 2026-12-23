export const OFFLINE_RECEPTION_OPERATIONS = [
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
] as const;

export type OfflineReceptionOperation = (typeof OFFLINE_RECEPTION_OPERATIONS)[number];

export function isOfflineReceptionOperation(
  value: unknown,
): value is OfflineReceptionOperation {
  return (
    typeof value === "string" &&
    (OFFLINE_RECEPTION_OPERATIONS as readonly string[]).includes(value)
  );
}

export const OFFLINE_RECEPTION_OPERATION_LABELS: Record<OfflineReceptionOperation, string> = {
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
};
