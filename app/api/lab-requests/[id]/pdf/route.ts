import { NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth/session";
import { buildLabRequestPdf } from "@/lib/documents/medical-pdf";
import { getLabRequestDetail, parseLabExams } from "@/lib/services/doctor";
import { getClinicSettings } from "@/lib/services/public";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSessionContext();
  if (!session) {
    return new NextResponse("Authentification requise.", { status: 401 });
  }
  if (!session.permissions.includes("lab_requests.print")) {
    return new NextResponse("Accès refusé.", { status: 403 });
  }

  const { id } = await params;
  const [detail, clinic] = await Promise.all([getLabRequestDetail(id), getClinicSettings()]);
  if (!detail) {
    return new NextResponse("Demande d'analyses introuvable.", { status: 404 });
  }
  if (detail.request.status === "draft") {
    return new NextResponse("Transmettez la demande avant de générer le PDF.", { status: 409 });
  }

  const pdf = await buildLabRequestPdf({
    clinic,
    doctorName: detail.doctorName?.replace(/^Dr\s+/i, "") ?? "Médecin prescripteur",
    request: detail.request,
    patient: detail.patient,
    exams: parseLabExams(detail.request.exams),
  });

  const download = new URL(request.url).searchParams.get("download") === "1";
  const filename = `demande-analyses-${detail.request.request_number}.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
