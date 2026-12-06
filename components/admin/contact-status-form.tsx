import { Button } from "@/components/ui/button";
import { updateContactMessageStatusFormAction } from "@/lib/actions/admin-messages";
import type { ContactStatus } from "@/types/database";

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

const OPTIONS: { value: ContactStatus; label: string }[] = [
  { value: "new", label: "Nouveau" },
  { value: "read", label: "Lu" },
  { value: "replied", label: "Répondu" },
  { value: "archived", label: "Archivé" },
];

export function ContactStatusForm({
  messageId,
  status,
  redirectTo,
}: {
  messageId: string;
  status: ContactStatus;
  redirectTo: string;
}) {
  return (
    <form action={updateContactMessageStatusFormAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="messageId" value={messageId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <select
        name="status"
        defaultValue={status}
        aria-label="Statut du message"
        className={SELECT_CLASS}
      >
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline">
        Mettre à jour
      </Button>
    </form>
  );
}
