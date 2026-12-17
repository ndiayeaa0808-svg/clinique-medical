import { NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth/session";
import { buildPrescriptionPdf } from "@/lib/documents/medical-pdf";
import { getPrescriptionDetail } from "@/lib/services/doctor";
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
  if (!session.permissions.includes("prescriptions.print")) {
    return new NextResponse("Accès refusé.", { status: 403 });
  }

  const { id } = await params;
  const [detail, clinic] = await Promise.all([getPrescriptionDetail(id), getClinicSettings()]);
  if (!detail) {
    return new NextResponse("Ordonnance introuvable.", { status: 404 });
  }
  if (detail.prescription.status === "draft") {
    return new NextResponse("Émettez l'ordonnance avant de générer le PDF.", { status: 409 });
  }

  const pdf = await buildPrescriptionPdf({
    clinic,
    doctorName: detail.doctorName?.replace(/^Dr\s+/i, "") ?? "Médecin prescripteur",
    prescription: detail.prescription,
    items: detail.items,
    patient: detail.patient,
  });

  const download = new URL(request.url).searchParams.get("download") === "1";
  const filename = `ordonnance-${detail.prescription.prescription_number}.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
