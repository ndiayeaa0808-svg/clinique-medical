import { NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth/session";
import { runIdempotentOfflineOperation } from "@/lib/offline/idempotency";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Map([
  ["application/pdf", ".pdf"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

const UPLOAD_ID_PATTERN = /^[A-Za-z0-9._:-]{8,110}$/;

type UploadOutcome =
  | { ok: true; fileName: string }
  | { ok: false; retryable: boolean; status?: number; error: string };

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
    return NextResponse.json({ ok: true, fileName: outcome.fileName });
  }
  return NextResponse.json(
    { ok: false, message: outcome.error, retryable: outcome.retryable },
    { status: outcome.status ?? 503 },
  );
}

async function processLabResultUpload(
  id: string,
  formData: FormData,
): Promise<UploadOutcome> {
  const fileValue = formData.get("file");
  if (!(fileValue instanceof File)) {
    return failure("Aucun fichier sélectionné.", 400);
  }
  const extension = ALLOWED_TYPES.get(fileValue.type);
  if (!extension) {
    return failure("Formats acceptés : PDF, JPEG, PNG ou WebP.", 400);
  }
  if (fileValue.size <= 0 || fileValue.size > MAX_FILE_BYTES) {
    return failure("Le fichier doit peser 10 Mo maximum.", 400);
  }

  const supabase = await createClient();
  const { data: labRequest } = await supabase
    .from("lab_requests")
    .select("id, clinic_id, status, result_file_path")
    .eq("id", id)
    .maybeSingle();

  if (!labRequest) {
    return failure("Demande d'analyses introuvable.", 404);
  }
  if (!["collected", "in_progress", "results_available"].includes(labRequest.status)) {
    return failure("Le compte rendu ne peut être joint qu'après le prélèvement.", 409);
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return failure("Le stockage des documents n'est pas disponible.", 500);
  }

  const safeOriginalName = fileValue.name.replace(/[\\/\u0000-\u001F]/g, "_").slice(0, 255) || `resultat${extension}`;
  const filePath = `lab-results/${labRequest.clinic_id}/${id}/${crypto.randomUUID()}${extension}`;

  try {
    const { error: uploadError } = await admin.storage
      .from("medical-documents")
      .upload(filePath, fileValue, { contentType: fileValue.type, upsert: false });
    if (uploadError) {
      return failure("L'envoi du fichier a échoué. Réessayez.", 500);
    }
  } catch {
    return failure("Le stockage des documents n'est pas disponible.", 500);
  }

  const { error: attachError } = await supabase.rpc("set_lab_result_file", {
    p_request_id: id,
    p_path: filePath,
    p_file_name: safeOriginalName,
    p_mime_type: fileValue.type,
    p_size_bytes: fileValue.size,
  });

  if (attachError) {
    await admin.storage.from("medical-documents").remove([filePath]).catch(() => undefined);
    return failure(attachError.message, 400);
  }

  if (labRequest.result_file_path && labRequest.result_file_path !== filePath) {
    await admin.storage.from("medical-documents").remove([labRequest.result_file_path]).catch(() => undefined);
  }

  return { ok: true, fileName: safeOriginalName };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json(
      { ok: false, retryable: true, message: "Votre session a expiré. Reconnectez-vous." },
      { status: 401 },
    );
  }
  if (!session.permissions.includes("lab_requests.process")) {
    return NextResponse.json({ ok: false, message: "Accès refusé : autorisation insuffisante." }, { status: 403 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, message: "Requête refusée." }, { status: 403 });
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ ok: false, message: "Demande invalide." }, { status: 400 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, message: "Requête invalide." }, { status: 400 });
  }

  const rawUploadId = formData.get("offlineUploadId");
  const offlineUploadId =
    typeof rawUploadId === "string" && UPLOAD_ID_PATTERN.test(rawUploadId)
      ? `upload_lab:${session.user.id}:${rawUploadId}`
      : null;

  const execute = () => processLabResultUpload(id, formData);
  const outcome = offlineUploadId
    ? await runIdempotentOfflineOperation({
        requestId: offlineUploadId,
        operation: "upload_lab_result",
        execute,
      })
    : await execute();

  return respond(outcome as UploadOutcome);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSessionContext();
  if (!session) {
    return new NextResponse("Authentification requise.", { status: 401 });
  }
  if (!session.permissions.includes("lab_requests.view")) {
    return new NextResponse("Accès refusé.", { status: 403 });
  }

  const { id } = await params;
  const supabase = await createClient();
  const { data: labRequest } = await supabase
    .from("lab_requests")
    .select("result_file_path, result_file_name, result_mime_type")
    .eq("id", id)
    .maybeSingle();

  if (!labRequest?.result_file_path) {
    return new NextResponse("Aucun compte rendu joint.", { status: 404 });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return new NextResponse("Le stockage des documents n'est pas disponible.", { status: 500 });
  }

  const { data: blob, error } = await admin.storage
    .from("medical-documents")
    .download(labRequest.result_file_path);
  if (error || !blob) {
    return new NextResponse("Le téléchargement a échoué.", { status: 500 });
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  const filename = encodeURIComponent(labRequest.result_file_name ?? "compte-rendu");
  return new NextResponse(await blob.arrayBuffer(), {
    status: 200,
    headers: {
      "Content-Type": labRequest.result_mime_type ?? "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${filename}`,
      "Cache-Control": "private, no-store",
    },
  });
}
