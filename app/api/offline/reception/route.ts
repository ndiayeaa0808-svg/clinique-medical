import { NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth/session";
import { runIdempotentOfflineOperation } from "@/lib/offline/idempotency";
import { isOfflineOperation } from "@/lib/offline/operations";
import { executeOfflineOperation } from "@/lib/offline/server-execute";

export const dynamic = "force-dynamic";

const MAX_ENTRIES = 300;
const MAX_KEY_LENGTH = 100;
const MAX_VALUE_LENGTH = 20000;
const MAX_TOTAL_LENGTH = 200000;
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{8,100}$/;

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json(
      {
        ok: false,
        retryable: true,
        error: "Session expirée. Reconnectez-vous pour synchroniser les actions enregistrées localement.",
      },
      { status: 401 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, retryable: false, error: "Requête invalide." },
      { status: 400 },
    );
  }

  if (!payload || typeof payload !== "object") {
    return NextResponse.json(
      { ok: false, retryable: false, error: "Requête invalide." },
      { status: 400 },
    );
  }

  const body = payload as { operation?: unknown; entries?: unknown; requestId?: unknown };
  const requestId =
    typeof body.requestId === "string" && REQUEST_ID_PATTERN.test(body.requestId)
      ? body.requestId
      : null;
  const operation = body.operation;
  if (!isOfflineOperation(operation)) {
    return NextResponse.json(
      { ok: false, retryable: false, error: "Action hors connexion inconnue." },
      { status: 400 },
    );
  }

  if (!Array.isArray(body.entries) || body.entries.length > MAX_ENTRIES) {
    return NextResponse.json(
      { ok: false, retryable: false, error: "Données hors connexion invalides." },
      { status: 400 },
    );
  }

  const entries: [string, string][] = [];
  let totalLength = 0;
  for (const item of body.entries) {
    if (
      !Array.isArray(item) ||
      item.length !== 2 ||
      typeof item[0] !== "string" ||
      typeof item[1] !== "string" ||
      item[0].length > MAX_KEY_LENGTH ||
      item[1].length > MAX_VALUE_LENGTH
    ) {
      return NextResponse.json(
        { ok: false, retryable: false, error: "Données hors connexion invalides." },
        { status: 400 },
      );
    }
    totalLength += item[0].length + item[1].length;
    entries.push([item[0], item[1]]);
  }
  if (totalLength > MAX_TOTAL_LENGTH) {
    return NextResponse.json(
      { ok: false, retryable: false, error: "Données hors connexion trop volumineuses." },
      { status: 413 },
    );
  }

  const result = await runIdempotentOfflineOperation({
    requestId,
    operation,
    execute: () => executeOfflineOperation(operation, entries),
  });
  return NextResponse.json(result);
}
