import { formatDateTime } from "@/lib/utils/format";

export const REMINDER_HORIZON_HOURS = 24;

export type ReminderWindow = {
  fromIso: string;
  toIso: string;
};

export function reminderWindow(now: Date, hours = REMINDER_HORIZON_HOURS): ReminderWindow {
  const from = new Date(now.getTime());
  const to = new Date(now.getTime() + hours * 60 * 60 * 1000);
  return { fromIso: from.toISOString(), toIso: to.toISOString() };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type ReminderContent = {
  title: string;
  body: string;
  subject: string;
  html: string;
};

export function buildReminderContent(input: {
  patientFirstName: string;
  doctorName: string | null;
  startsAt: string;
}): ReminderContent {
  const when = formatDateTime(input.startsAt);
  const withDoctor = input.doctorName ? ` avec ${input.doctorName}` : "";
  const title = "Rappel de rendez-vous";
  const body = `Votre rendez-vous${withDoctor} est prévu le ${when}.`;
  const subject = `Rappel : rendez-vous le ${when}`;
  const safeFirstName = escapeHtml(input.patientFirstName || "patient");
  const safeDoctor = input.doctorName ? escapeHtml(input.doctorName) : null;

  const html = [
    '<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#0f172a">',
    `<h1 style="font-size:18px">${title}</h1>`,
    `<p>Bonjour ${safeFirstName},</p>`,
    `<p>Nous vous rappelons votre rendez-vous${
      safeDoctor ? ` avec <strong>${safeDoctor}</strong>` : ""
    } prévu le <strong>${escapeHtml(when)}</strong>.</p>`,
    "<p>Merci de vous présenter 10 minutes avant l'heure.</p>",
    "</div>",
  ].join("");

  return { title, body, subject, html };
}
