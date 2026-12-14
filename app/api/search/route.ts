import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const term = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (term.length < 2) {
    return NextResponse.json({ patients: [], invoices: [] });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const safe = term
    .slice(0, 60)
    .replace(/[%_,()]/g, " ")
    .trim();
  if (safe.length === 0) {
    return NextResponse.json({ patients: [], invoices: [] });
  }

  const pattern = `%${safe}%`;

  const [patients, invoices] = await Promise.all([
    supabase
      .from("patients")
      .select("id, first_name, last_name, patient_number")
      .is("deleted_at", null)
      .or(`first_name.ilike.${pattern},last_name.ilike.${pattern},patient_number.ilike.${pattern}`)
      .order("last_name", { ascending: true })
      .limit(6),
    supabase
      .from("invoices")
      .select("id, invoice_number, total_xof, status")
      .ilike("invoice_number", pattern)
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  return NextResponse.json({
    patients: patients.data ?? [],
    invoices: invoices.data ?? [],
  });
}
