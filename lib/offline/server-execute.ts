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
} from "@/lib/actions/hospitalization";
import { setPatientArchiveFormAction } from "@/lib/actions/patients";
import {
  recordLabResultsFormAction,
  updateLabRequestStatusFormAction,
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
import type { OfflineReceptionOperation } from "@/lib/offline/operations";

type FormAction = (formData: FormData) => Promise<void>;

const OPERATION_HANDLERS: Record<OfflineReceptionOperation, FormAction> = {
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
};

export type OfflineOperationResult =
  | { ok: true; redirectTo?: string }
  | { ok: false; retryable: boolean; error: string; redirectTo?: string };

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
  operation: OfflineReceptionOperation,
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
