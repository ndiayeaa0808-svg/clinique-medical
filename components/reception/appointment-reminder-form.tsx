import { MessageCircle, Phone } from "lucide-react";

import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildReminderContent } from "@/lib/notifications/reminders";
import { formatDateTime } from "@/lib/utils/format";
import type {
  AppointmentReminderRow,
  ReminderChannel,
  ReminderOutcome,
} from "@/types/database";

const CHANNEL_LABEL: Record<ReminderChannel, string> = {
  call: "Appel",
  whatsapp: "WhatsApp",
};

const OUTCOME_LABEL: Record<ReminderOutcome, string> = {
  sent: "Envoyé",
  reached: "Patient joint",
  no_answer: "Sans réponse",
  callback: "À rappeler",
};

const SELECT_CLASS =
  "border-input h-8 w-full rounded-md border bg-transparent px-2 text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function AppointmentReminderForm({
  appointmentId,
  redirectTo,
  phone,
  patientFirstName,
  doctorName,
  startsAt,
  reminder,
}: {
  appointmentId: string;
  redirectTo: string;
  phone: string | null;
  patientFirstName: string;
  doctorName: string | null;
  startsAt: string;
  reminder: AppointmentReminderRow | null;
}) {
  const telHref = phone ? `tel:${phone.replace(/\s+/g, "")}` : null;
  const whatsappDigits = phone ? phone.replace(/\D/g, "") : "";
  const whatsappText = buildReminderContent({ patientFirstName, doctorName, startsAt }).body;
  const whatsappHref =
    whatsappDigits.length > 0
      ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(whatsappText)}`
      : null;

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {telHref ? (
          <Button asChild size="sm" variant="outline">
            <a href={telHref}>
              <Phone className="size-3.5" />
              Appeler
            </a>
          </Button>
        ) : (
          <span className="text-muted-foreground text-xs">Aucun téléphone</span>
        )}
        {whatsappHref ? (
          <Button asChild size="sm" variant="outline">
            <a href={whatsappHref} target="_blank" rel="noreferrer">
              <MessageCircle className="size-3.5" />
              WhatsApp
            </a>
          </Button>
        ) : null}
        <details className="text-xs">
          <summary className="text-muted-foreground hover:text-foreground cursor-pointer select-none">
            Journaliser le rappel
          </summary>
          <OfflineForm
            operation="log_appointment_reminder"
            label="Journalisation du rappel"
            className="mt-2 grid gap-2 sm:grid-cols-[9rem_10rem_1fr_auto]"
          >
            <input type="hidden" name="appointmentId" value={appointmentId} />
            <input type="hidden" name="redirectTo" value={redirectTo} />
            <select name="channel" defaultValue="call" aria-label="Canal" className={SELECT_CLASS}>
              <option value="call">Appel</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
            <select name="outcome" defaultValue="sent" aria-label="Résultat" className={SELECT_CLASS}>
              {(Object.keys(OUTCOME_LABEL) as ReminderOutcome[]).map((outcome) => (
                <option key={outcome} value={outcome}>
                  {OUTCOME_LABEL[outcome]}
                </option>
              ))}
            </select>
            <Input
              name="notes"
              maxLength={280}
              placeholder="Note (facultatif)"
              aria-label="Note sur le rappel"
              className="h-8 text-xs"
            />
            <Button type="submit" size="sm">
              Enregistrer
            </Button>
          </OfflineForm>
        </details>
      </div>
      {reminder ? (
        <p className="text-muted-foreground text-xs">
          Dernier rappel : {CHANNEL_LABEL[reminder.channel]} ·{" "}
          {OUTCOME_LABEL[reminder.outcome]} · {formatDateTime(reminder.created_at)}
          {reminder.notes ? ` · ${reminder.notes}` : ""}
        </p>
      ) : (
        <p className="text-muted-foreground text-xs">Aucun rappel enregistré.</p>
      )}
    </div>
  );
}
