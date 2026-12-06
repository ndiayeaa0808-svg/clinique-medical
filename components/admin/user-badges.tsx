import { ROLE_LABEL } from "@/lib/permissions/roles";
import { cn } from "@/lib/utils";
import type { AccountStatus, UserRoleDb } from "@/types/database";

const ROLE_CLASS: Record<UserRoleDb, string> = {
  admin: "border-primary/30 bg-primary/10 text-primary",
  doctor: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  receptionist: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  patient: "border-border bg-muted text-muted-foreground",
};

const ROLE_ORDER: readonly UserRoleDb[] = ["admin", "doctor", "receptionist", "patient"];

export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = {
  active: "Actif",
  disabled: "Désactivé",
  blocked: "Bloqué",
  suspended: "Suspendu",
};

const ACCOUNT_STATUS_CLASS: Record<AccountStatus, string> = {
  active: "border-success/30 bg-success/10 text-success",
  disabled: "border-destructive/30 bg-destructive/10 text-destructive",
  blocked: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  suspended: "border-border bg-muted text-muted-foreground",
};

export function RoleBadge({ role, active = true }: { role: UserRoleDb; active?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        active
          ? ROLE_CLASS[role]
          : "border-border text-muted-foreground border-dashed bg-transparent line-through",
      )}
    >
      {ROLE_LABEL[role]}
    </span>
  );
}

export function RoleBadges({
  roles,
}: {
  roles: readonly { role: UserRoleDb; is_active: boolean }[];
}) {
  if (roles.length === 0) {
    return <span className="text-muted-foreground text-xs">Aucun rôle actif</span>;
  }

  const activeRoles = roles.filter((role) => role.is_active);
  const display = activeRoles.length > 0 ? activeRoles : roles;

  return (
    <span className="flex flex-wrap gap-1">
      {display
        .slice()
        .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
        .map((role) => (
          <RoleBadge key={role.role} role={role.role} active={role.is_active} />
        ))}
    </span>
  );
}

/** Badge actif/inactif générique (services, spécialités, médecins…). */
export function AccountStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        isActive
          ? "border-success/30 bg-success/10 text-success"
          : "border-destructive/30 bg-destructive/10 text-destructive",
      )}
    >
      {isActive ? "Actif" : "Désactivé"}
    </span>
  );
}

/** Badge du statut de compte (active | disabled | blocked | suspended). */
export function UserAccountStatusBadge({ status }: { status: AccountStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        ACCOUNT_STATUS_CLASS[status],
      )}
    >
      {ACCOUNT_STATUS_LABEL[status]}
    </span>
  );
}
