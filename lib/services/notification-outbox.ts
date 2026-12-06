import "server-only";

import { sendEmail } from "@/lib/email/send";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

export type EnqueueEmailInput = {
  to: string;
  subject: string;
  html: string;
  appointmentId?: string;
  scheduledFor?: Date;
};

export type OutboxProcessResult = {
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
};

function readString(payload: Json, key: string): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const value = (payload as Record<string, Json>)[key];
  return typeof value === "string" ? value : null;
}

export async function enqueueEmail(input: EnqueueEmailInput): Promise<void> {
  const supabase = createAdminClient();
  await supabase.from("notification_outbox").insert({
    channel: "email",
    to_address: input.to,
    template: "appointment_reminder",
    payload: {
      subject: input.subject,
      html: input.html,
      ...(input.appointmentId ? { appointment_id: input.appointmentId } : {}),
    },
    scheduled_for: (input.scheduledFor ?? new Date()).toISOString(),
  });
}

export async function processEmailOutbox(limit = 25): Promise<OutboxProcessResult> {
  const supabase = createAdminClient();
  const { data: rows } = await supabase
    .from("notification_outbox")
    .select("*")
    .eq("status", "queued")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(limit);

  const result: OutboxProcessResult = { processed: 0, sent: 0, failed: 0, skipped: 0 };

  for (const row of rows ?? []) {
    result.processed += 1;
    const subject = readString(row.payload, "subject") ?? "Notification";
    const html = readString(row.payload, "html") ?? "<p>Notification</p>";
    const outcome = await sendEmail({ to: row.to_address, subject, html });

    if (outcome.sent || outcome.skipped) {
      result.sent += outcome.sent ? 1 : 0;
      result.skipped += outcome.skipped ? 1 : 0;
      await supabase
        .from("notification_outbox")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          attempts: row.attempts + 1,
          last_error: outcome.skipped ? "Mode démonstration (Resend non configuré)" : null,
        })
        .eq("id", row.id);
    } else {
      result.failed += 1;
      await supabase
        .from("notification_outbox")
        .update({
          status: "failed",
          attempts: row.attempts + 1,
          last_error: outcome.error ?? "Échec d'envoi",
        })
        .eq("id", row.id);
    }
  }

  return result;
}
