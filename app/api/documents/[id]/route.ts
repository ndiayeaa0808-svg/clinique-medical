import { NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSessionContext();
  if (!session) {
    return new NextResponse("Authentification requise.", { status: 401 });
  }

  if (session.role !== "doctor" && session.role !== "admin") {
    return new NextResponse("Accès refusé.", { status: 403 });
  }

  const { id } = await params;
  const supabase = await createClient();
  const { data: document } = await supabase
    .from("medical_documents")
    .select("file_path, original_name")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!document) {
    return new NextResponse("Document introuvable.", { status: 404 });
  }

  const { data, error } = await supabase.storage
    .from("medical-documents")
    .createSignedUrl(document.file_path, 60, { download: document.original_name });

  if (error || !data?.signedUrl) {
    return new NextResponse("Le téléchargement a échoué. Réessayez.", { status: 500 });
  }

  return NextResponse.redirect(data.signedUrl);
}
