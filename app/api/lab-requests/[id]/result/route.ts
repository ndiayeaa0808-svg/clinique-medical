import { NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth/session";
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

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSessionContext();
  if (!session) {
    return jsonError("Votre session a expiré. Reconnectez-vous.", 401);
  }
  if (!session.permissions.includes("lab_requests.process")) {
    return jsonError("Accès refusé : autorisation insuffisante.", 403);
  }
  if (!isSameOrigin(request)) {
    return jsonError("Requête refusée.", 403);
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return jsonError("Demande invalide.", 400);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Requête invalide.", 400);
  }
  const fileValue = formData.get("file");
  if (!(fileValue instanceof File)) {
    return jsonError("Aucun fichier sélectionné.", 400);
  }
  const extension = ALLOWED_TYPES.get(fileValue.type);
  if (!extension) {
    return jsonError("Formats acceptés : PDF, JPEG, PNG ou WebP.", 400);
  }
  if (fileValue.size <= 0 || fileValue.size > MAX_FILE_BYTES) {
    return jsonError("Le fichier doit peser 10 Mo maximum.", 400);
  }

  const supabase = await createClient();
  const { data: labRequest } = await supabase
    .from("lab_requests")
    .select("id, clinic_id, status, result_file_path")
    .eq("id", id)
    .maybeSingle();

  if (!labRequest) {
    return jsonError("Demande d'analyses introuvable.", 404);
  }
  if (!["collected", "in_progress", "results_available"].includes(labRequest.status)) {
    return jsonError("Le compte rendu ne peut être joint qu'après le prélèvement.", 409);
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Le stockage des documents n'est pas disponible.", 500);
  }

  const safeOriginalName = fileValue.name.replace(/[\\/\u0000-\u001F]/g, "_").slice(0, 255) || `resultat${extension}`;
  const filePath = `lab-results/${labRequest.clinic_id}/${id}/${crypto.randomUUID()}${extension}`;

  try {
    const { error: uploadError } = await admin.storage
      .from("medical-documents")
      .upload(filePath, fileValue, { contentType: fileValue.type, upsert: false });
    if (uploadError) {
      return jsonError("L'envoi du fichier a échoué. Réessayez.", 500);
    }
  } catch {
    return jsonError("Le stockage des documents n'est pas disponible.", 500);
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
    return jsonError(attachError.message, 400);
  }

  if (labRequest.result_file_path && labRequest.result_file_path !== filePath) {
    await admin.storage.from("medical-documents").remove([labRequest.result_file_path]).catch(() => undefined);
  }

  return NextResponse.json({ ok: true, fileName: safeOriginalName });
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
