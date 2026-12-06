import "server-only";

import { getServerEnv } from "@/lib/env";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
};

export type EmailResult = {
  sent: boolean;
  skipped?: boolean;
  error?: string;
};

/**
 * Envoi d'email via l'API REST Resend (aucune dépendance supplémentaire).
 * Sans configuration Resend, le message est journalisé en console (mode démo),
 * conformément à l'hypothèse H6 : aucune donnée médicale sensible dans les emails.
 */
export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  const { RESEND_API_KEY, RESEND_FROM_EMAIL } = getServerEnv();

  if (!RESEND_API_KEY || !RESEND_FROM_EMAIL) {
    console.info(`[email:mode-démo] ${message.to} — ${message.subject}`);
    return { sent: false, skipped: true };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: RESEND_FROM_EMAIL,
        to: [message.to],
        subject: message.subject,
        html: message.html,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        sent: false,
        error: `Resend ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
      };
    }

    return { sent: true };
  } catch (error) {
    return {
      sent: false,
      error: error instanceof Error ? error.message : "Erreur réseau Resend",
    };
  }
}
