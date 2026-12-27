import { RoleBadge } from "@/components/admin/user-badges";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { ROLE_DESCRIPTION, ROLE_LABEL } from "@/lib/permissions/roles";
import type { UserRoleDb, UserRoleRow } from "@/types/database";

const ROLE_ORDER: readonly UserRoleDb[] = ["admin", "doctor", "receptionist", "patient"];

export function UserRoleEditor({
  userId,
  roles,
  redirectTo,
  disabled = false,
  disabledReason,
}: {
  userId: string;
  roles: readonly Pick<UserRoleRow, "role" | "is_active">[];
  redirectTo: string;
  disabled?: boolean;
  disabledReason?: string;
}) {
  const activeRoles = new Set(roles.filter((role) => role.is_active).map((role) => role.role));

  return (
    <ul className="divide-y">
      {ROLE_ORDER.map((role) => {
        const isActive = activeRoles.has(role);

        return (
          <li
            key={role}
            className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div className="grid gap-1">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {ROLE_LABEL[role]}
                <RoleBadge role={role} active={isActive} />
              </span>
              <span className="text-muted-foreground text-xs">{ROLE_DESCRIPTION[role]}</span>
            </div>

            {disabled ? (
              <span className="text-muted-foreground text-xs">
                {disabledReason ?? "Non modifiable"}
              </span>
            ) : (
              <OfflineForm operation="set_user_role">
                <input type="hidden" name="userId" value={userId} />
                <input type="hidden" name="role" value={role} />
                <input type="hidden" name="isActive" value={isActive ? "false" : "true"} />
                <input type="hidden" name="redirectTo" value={redirectTo} />
                <Button type="submit" size="sm" variant={isActive ? "destructive" : "default"}>
                  {isActive ? "Retirer" : "Attribuer"}
                </Button>
              </OfflineForm>
            )}
          </li>
        );
      })}
    </ul>
  );
}
