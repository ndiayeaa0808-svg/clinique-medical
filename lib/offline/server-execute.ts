import "server-only";

import { cancelCashReceiptFormAction } from "@/lib/actions/cash";
import {
  cancelInvoiceFormAction,
  createInvoiceFormAction,
  payInvoiceBalanceFormAction,
  quickPayFormAction,
  recordPaymentFormAction,
  updateInvoiceFormAction,
} from "@/lib/actions/billing";
import {
  addHospitalizationChargeFormAction,
  admitHospitalizationFormAction,
  cancelHospitalizationFormAction,
  dischargeHospitalizationFormAction,
  syncHospitalizationFormAction,
} from "@/lib/actions/hospitalization";
import { setPatientArchiveFormAction, recordHospitalizationFormAction } from "@/lib/actions/patients";
import {
  recordLabResultsFormAction,
  updateLabRequestStatusFormAction,
  savePrescriptionDraftFormAction,
  issuePrescriptionFormAction,
  cancelPrescriptionFormAction,
  saveLabRequestDraftFormAction,
  submitLabRequestFormAction,
  createDirectPrescriptionFormAction,
  createDirectLabRequestFormAction,
} from "@/lib/actions/prescriptions";
import {
  completeQueueTicketFormAction,
  issueQueueTicketFormAction,
  setQueueTicketStatusFormAction,
} from "@/lib/actions/queue";
import {
  createPatientFormAction,
  guichetCheckInFormAction,
  receptionUpdateAppointmentStatusFormAction,
  staffBookAppointmentFormAction,
} from "@/lib/actions/reception";
import { logAppointmentReminderFormAction } from "@/lib/actions/reminders";
import {
  addAllergyFormAction,
  addDiagnosisFormAction,
  amendConsultationFormAction,
  deleteAllergyFormAction,
  deleteDiagnosisFormAction,
  finalizeConsultationFormAction,
  saveConsultationFormAction,
  saveMedicalRecordFormAction,
  startConsultationFormAction,
  startDirectConsultationFormAction,
  takeChargeFormAction,
  transferChargeFormAction,
  updateAppointmentStatusFormAction,
} from "@/lib/actions/doctor";
import { createExpenseFormAction, deleteExpenseFormAction } from "@/lib/actions/expenses";
import { updateClinicHourFormAction, updateClinicSettingsFormAction } from "@/lib/actions/admin-settings";
import {
  createServiceFormAction,
  createSpecialtyFormAction,
  deleteServiceFormAction,
  deleteSpecialtyFormAction,
  updateServiceFormAction,
  updateServicePricingFormAction,
  updateSpecialtyFormAction,
} from "@/lib/actions/admin-catalog";
import {
  saveLabExamCatalogFormAction,
  saveMedicationCatalogFormAction,
} from "@/lib/actions/medical-catalog";
import {
  addDoctorBlockedSlotFormAction,
  createDoctorFormAction,
  decideLeaveFormAction,
  deleteDoctorBlockedSlotFormAction,
  deleteDoctorScheduleFormAction,
  saveDoctorScheduleFormAction,
  updateDoctorFormAction,
} from "@/lib/actions/admin-doctors";
import {
  setUserPermissionFormAction,
  setUserRoleFormAction,
  setUserStatusFormAction,
} from "@/lib/actions/admin-users";
import type { OfflineOperation } from "@/lib/offline/operations";

type FormAction = (formData: FormData) => Promise<void>;

const OPERATION_HANDLERS: Record<OfflineOperation, FormAction> = {
  // Réception
  issue_queue_ticket: issueQueueTicketFormAction,
  set_queue_status: setQueueTicketStatusFormAction,
  complete_queue_ticket: completeQueueTicketFormAction,
  guichet_check_in: guichetCheckInFormAction,
  create_patient: createPatientFormAction,
  book_appointment: staffBookAppointmentFormAction,
  update_appointment_status: receptionUpdateAppointmentStatusFormAction,
  quick_pay: quickPayFormAction,
  create_invoice: createInvoiceFormAction,
  pay_invoice_balance: payInvoiceBalanceFormAction,
  record_payment: recordPaymentFormAction,
  cancel_invoice: cancelInvoiceFormAction,
  update_invoice: updateInvoiceFormAction,
  cancel_cash_receipt: cancelCashReceiptFormAction,
  archive_patient: setPatientArchiveFormAction,
  log_appointment_reminder: logAppointmentReminderFormAction,
  record_lab_results: recordLabResultsFormAction,
  update_lab_request_status: updateLabRequestStatusFormAction,
  admit_hospitalization: admitHospitalizationFormAction,
  add_hospitalization_charge: addHospitalizationChargeFormAction,
  discharge_hospitalization: dischargeHospitalizationFormAction,
  cancel_hospitalization: cancelHospitalizationFormAction,
  sync_hospitalization: syncHospitalizationFormAction,
  // Médecin / dossier médical
  doctor_update_appointment_status: updateAppointmentStatusFormAction,
  take_appointment_charge: takeChargeFormAction,
  transfer_appointment_charge: transferChargeFormAction,
  start_consultation: startConsultationFormAction,
  start_direct_consultation: startDirectConsultationFormAction,
  save_consultation: saveConsultationFormAction,
  finalize_consultation: finalizeConsultationFormAction,
  amend_consultation: amendConsultationFormAction,
  add_diagnosis: addDiagnosisFormAction,
  delete_diagnosis: deleteDiagnosisFormAction,
  save_medical_record: saveMedicalRecordFormAction,
  add_allergy: addAllergyFormAction,
  delete_allergy: deleteAllergyFormAction,
  record_hospitalization: recordHospitalizationFormAction,
  // Ordonnances et analyses
  save_prescription_draft: savePrescriptionDraftFormAction,
  issue_prescription: issuePrescriptionFormAction,
  cancel_prescription: cancelPrescriptionFormAction,
  save_lab_request_draft: saveLabRequestDraftFormAction,
  submit_lab_request: submitLabRequestFormAction,
  create_direct_prescription: createDirectPrescriptionFormAction,
  create_direct_lab_request: createDirectLabRequestFormAction,
  // Administration
  create_expense: createExpenseFormAction,
  delete_expense: deleteExpenseFormAction,
  update_clinic_settings: updateClinicSettingsFormAction,
  update_clinic_hour: updateClinicHourFormAction,
  create_service: createServiceFormAction,
  update_service: updateServiceFormAction,
  update_service_pricing: updateServicePricingFormAction,
  delete_service: deleteServiceFormAction,
  create_specialty: createSpecialtyFormAction,
  update_specialty: updateSpecialtyFormAction,
  delete_specialty: deleteSpecialtyFormAction,
  save_medication_catalog: saveMedicationCatalogFormAction,
  save_lab_exam_catalog: saveLabExamCatalogFormAction,
  create_doctor: createDoctorFormAction,
  update_doctor: updateDoctorFormAction,
  decide_leave: decideLeaveFormAction,
  save_doctor_schedule: saveDoctorScheduleFormAction,
  delete_doctor_schedule: deleteDoctorScheduleFormAction,
  add_doctor_blocked_slot: addDoctorBlockedSlotFormAction,
  delete_doctor_blocked_slot: deleteDoctorBlockedSlotFormAction,
  set_user_role: setUserRoleFormAction,
  set_user_status: setUserStatusFormAction,
  set_user_permission: setUserPermissionFormAction,
};

export type OfflineOperationResult =
  | { ok: true; redirectTo?: string }
  | {
      ok: false;
      retryable: boolean;
      error: string;
      redirectTo?: string;
      blocked?: boolean;
    };

const TRANSIENT_ERROR_PATTERN =
  /(fetch failed|failed to fetch|networkerror|econnrefused|econnreset|etimedout|eai_again|enotfound|socket hang up|temporarily unavailable|service unavailable|too many requests|trop de requêtes|timeout)/i;

function isTransientError(message: string): boolean {
  return TRANSIENT_ERROR_PATTERN.test(message);
}

function extractRedirectDestination(error: unknown): string | null {
  if (!error || typeof error !== "object" || !("digest" in error)) {
    return null;
  }
  const digest = (error as { digest?: unknown }).digest;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT;")) {
    return null;
  }
  const parts = digest.split(";");
  if (parts.length < 4) {
    return null;
  }
  const destination = parts.slice(2, -2).join(";");
  try {
    const url = new URL(destination, "http://localhost");
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export async function executeOfflineOperation(
  operation: OfflineOperation,
  entries: [string, string][],
): Promise<OfflineOperationResult> {
  const handler = OPERATION_HANDLERS[operation];
  if (!handler) {
    return { ok: false, retryable: false, error: "Action hors connexion inconnue." };
  }

  const formData = new FormData();
  for (const [key, value] of entries) {
    formData.append(key, value);
  }

  try {
    await handler(formData);
    return { ok: true };
  } catch (error) {
    const redirectTo = extractRedirectDestination(error);
    if (redirectTo) {
      const target = new URL(redirectTo, "http://localhost");
      const message = target.searchParams.get("erreur");
      if (target.searchParams.get("conflit") === "1") {
        // Conflit de version : l'action est conservée de côté pour résolution
        // explicite. Elle n'est ni rejouée automatiquement ni supprimée.
        return {
          ok: false,
          retryable: false,
          blocked: true,
          error: message ?? "Conflit de version : une modification plus récente existe.",
          redirectTo,
        };
      }
      if (message) {
        return { ok: false, retryable: isTransientError(message), error: message, redirectTo };
      }
      return { ok: true, redirectTo };
    }
    console.error(`[offline] opération ${operation} en échec inattendu`, error);
    return {
      ok: false,
      retryable: true,
      error: "Service momentanément indisponible. Nouvel essai automatique.",
    };
  }
}
