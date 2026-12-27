import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LeaveStatus } from "@/types/database";

export function LeaveDecisionActions({
  leaveId,
  status,
  decisionNote,
  redirectTo,
}: {
  leaveId: string;
  status: LeaveStatus;
  decisionNote?: string | null;
  redirectTo: string;
}) {
  if (status === "pending") {
    return (
      <OfflineForm operation="decide_leave" className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="leaveId" value={leaveId} />
        <input type="hidden" name="redirectTo" value={redirectTo} />
        <Input
          name="note"
          placeholder="Note de décision (optionnel)"
          aria-label="Note de décision"
          className="h-8 w-48"
        />
        <Button type="submit" name="status" value="approved" size="sm">
          Approuver
        </Button>
        <Button type="submit" name="status" value="rejected" size="sm" variant="destructive">
          Refuser
        </Button>
      </OfflineForm>
    );
  }

  return (
    <OfflineForm operation="decide_leave" className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="leaveId" value={leaveId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <Input
        name="note"
        defaultValue={decisionNote ?? ""}
        placeholder="Note de décision (optionnel)"
        aria-label="Note de décision"
        className="h-8 w-48"
      />
      <Button type="submit" name="status" value="pending" size="sm" variant="outline">
        Remettre en attente
      </Button>
    </OfflineForm>
  );
}
