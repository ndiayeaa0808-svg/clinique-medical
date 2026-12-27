import { ShieldCheck } from "lucide-react";

import { ACCOUNT_STATUS_LABEL } from "@/components/admin/user-badges";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AccountStatus } from "@/types/database";

const STATUS_ORDER: readonly AccountStatus[] = ["active", "disabled", "blocked", "suspended"];

function toDateTimeLocal(value: string | null): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, 16);
}

export function UserAccountStatusForm({
  userId,
  status,
  blockedUntil,
  statusReason,
  redirectTo,
  disabled = false,
}: {
  userId: string;
  status: AccountStatus;
  blockedUntil: string | null;
  statusReason: string | null;
  redirectTo: string;
  disabled?: boolean;
}) {
  if (disabled) {
    return (
      <p className="text-muted-foreground text-sm">
        Vous ne pouvez pas modifier le statut de votre propre compte.
      </p>
    );
  }

  return (
    <OfflineForm operation="set_user_status" className="grid gap-3">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />

      <div className="grid gap-1">
        <Label htmlFor="account-status" className="text-xs">
          Statut
        </Label>
        <select
          id="account-status"
          name="status"
          defaultValue={status}
          className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
        >
          {STATUS_ORDER.map((value) => (
            <option key={value} value={value}>
              {ACCOUNT_STATUS_LABEL[value]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-1">
        <Label htmlFor="account-blocked-until" className="text-xs">
          Blocage temporaire jusqu&apos;au (optionnel)
        </Label>
        <Input
          id="account-blocked-until"
          name="blockedUntil"
          type="datetime-local"
          defaultValue={toDateTimeLocal(blockedUntil)}
        />
        <p className="text-muted-foreground text-xs">
          Utilisé uniquement avec le statut « Bloqué ». Vide = blocage illimité.
        </p>
      </div>

      <div className="grid gap-1">
        <Label htmlFor="account-status-reason" className="text-xs">
          Motif (optionnel)
        </Label>
        <Textarea
          id="account-status-reason"
          name="reason"
          rows={2}
          maxLength={500}
          defaultValue={statusReason ?? ""}
          placeholder="Ex. : congé prolongé, mesure disciplinaire…"
        />
      </div>

      <Button type="submit" size="sm" className="w-fit">
        <ShieldCheck className="size-4" />
        Mettre à jour le statut
      </Button>
    </OfflineForm>
  );
}
