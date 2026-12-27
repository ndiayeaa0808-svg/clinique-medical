import { NextResponse } from "next/server";

import type { SessionContext } from "@/lib/auth/session";
import { getSessionContext } from "@/lib/auth/session";
import { runIdempotentOfflineOperation } from "@/lib/offline/idempotency";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  documentFileError,
  documentUploadSchema,
  safeDocumentFileName,
} from "@/lib/validations/documents";

export const runtime = "nodejs";

const UPLOAD_ID_PATTERN = /^[A-Za-z0-9._:-]{8,110}$/;

type UploadOutcome =
  | { ok: true; id: string }
  | { ok: false; retryable: boolean; status?: number; error: string };

function jsonError(message: string, status: number, retryable = false) {
  return NextResponse.json({ ok: false, retryable, message }, { status });
}

function failure(message: string, status: number): UploadOutcome {
  return {
    ok: false,
    status,
    retryable: status === 401 || status === 408 || status === 429 || status >= 500,
    error: message,
  };
}

function respond(outcome: UploadOutcome) {
  if (outcome.ok) {
    return NextResponse.json({ ok: true, id: outcome.id });
  }
  return NextResponse.json(
    { ok: false, message: outcome.error, retryable: outcome.retryable },
    { status: outcome.status ?? 503 },
  );
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

async function processDocumentUpload(
  formData: FormData,
  session: SessionContext,
): Promise<UploadOutcome> {
  const fileValue = formData.get("file");
  if (!(fileValue instanceof File)) {
    return failure("Aucun fichier sélectionné.", 400);
  }

  const parsed = documentUploadSchema.safeParse({
    patientId: String(formData.get("patientId") ?? ""),
    category: formData.get("category"),
    isConfidential: formData.get("isConfidential") === "true",
  });

  if (!parsed.success) {
    return failure(parsed.error.issues[0]?.message ?? "Données invalides.", 400);
  }

  const fileError = documentFileError(fileValue);
  if (fileError) {
    return failure(fileError, 400);
  }

  const { patientId, category, isConfidential } = parsed.data;
  const supabase = await createClient();

  const { data: patient } = await supabase
    .from("patients")
    .select("id")
    .eq("id", patientId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!patient) {
    return failure("Patient introuvable ou accès non autorisé.", 403);
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return failure("Le stockage des documents n'est pas disponible.", 500);
  }

  const originalName = safeDocumentFileName(fileValue.name);
  const extension = originalName.includes(".")
    ? originalName.slice(originalName.lastIndexOf(".")).toLowerCase()
    : "";
  const filePath = `${patientId}/${crypto.randomUUID()}${extension}`;

  const { data: inserted, error: insertError } = await supabase
    .from("medical_documents")
    .insert({
      patient_id: patientId,
      uploaded_by: session.user.id,
      category,
      file_path: filePath,
      mime_type: fileValue.type,
      size_bytes: fileValue.size,
      original_name: originalName,
      is_confidential: isConfidential,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    return failure("Vous n'êtes pas autorisé à ajouter ce document pour ce patient.", 403);
  }

  try {
    const { error: uploadError } = await admin.storage
      .from("medical-documents")
      .upload(filePath, fileValue, { contentType: fileValue.type, upsert: false });

    if (uploadError) {
      await admin.from("medical_documents").delete().eq("id", inserted.id);
      return failure("L'envoi du fichier a échoué. Réessayez.", 500);
    }
  } catch {
    await admin.from("medical_documents").delete().eq("id", inserted.id);
    return failure("Le stockage des documents n'est pas disponible.", 500);
  }

  return { ok: true, id: inserted.id };
}

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return jsonError("Votre session a expiré. Reconnectez-vous.", 401, true);
  }

  if (session.role !== "doctor" && session.role !== "admin") {
    return jsonError("Vous n'êtes pas autorisé à déposer un document.", 403);
  }

  if (!isSameOrigin(request)) {
    return jsonError("Requête refusée.", 403);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Requête invalide.", 400);
  }

  // Identifiant stable fourni par la file hors ligne : garantit qu'un renvoi
  // après coupure ne crée pas un second document dans le dossier.
  const rawUploadId = formData.get("offlineUploadId");
  const offlineUploadId =
    typeof rawUploadId === "string" && UPLOAD_ID_PATTERN.test(rawUploadId)
      ? `upload:${session.user.id}:${rawUploadId}`
      : null;

  const execute = () => processDocumentUpload(formData, session);
  const outcome = offlineUploadId
    ? await runIdempotentOfflineOperation({
        requestId: offlineUploadId,
        operation: "upload_document",
        execute,
      })
    : await execute();

  return respond(outcome as UploadOutcome);
}
