import { Button } from "@/components/ui/button";
import { setUserPermissionFormAction } from "@/lib/actions/admin-users";
import { PERMISSION_GROUPS, PERMISSION_LABELS } from "@/lib/permissions/catalog";
import type { AdminUserPermissionState } from "@/lib/services/admin-users";

const SELECT_CLASS =
  "border-input h-8 rounded-md border bg-transparent px-2 text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function UserPermissionsEditor({
  userId,
  state,
  redirectTo,
  disabled = false,
  disabledReason,
}: {
  userId: string;
  state: AdminUserPermissionState;
  redirectTo: string;
  disabled?: boolean;
  disabledReason?: string;
}) {
  const defaults = new Set(state.roleDefaults);
  const overrides = new Map(state.overrides.map((row) => [row.permissionKey, row.allowed]));

  if (disabled) {
    return (
      <p className="text-muted-foreground text-sm">
        {disabledReason ?? "Permissions non modifiables depuis votre propre compte."}
      </p>
    );
  }

  return (
    <div className="grid gap-5">
      {PERMISSION_GROUPS.map((group) => (
        <section key={group.key} className="grid gap-2">
          <h3 className="text-sm font-semibold">{group.label}</h3>
          <ul className="divide-y">
            {group.permissions.map((permission) => {
              const roleDefault = defaults.has(permission);
              const override = overrides.get(permission);
              const current = override === undefined ? "inherit" : override ? "allow" : "deny";

              return (
                <li
                  key={permission}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                >
                  <div className="grid gap-0.5">
                    <span className="text-sm">{PERMISSION_LABELS[permission]}</span>
                    <span className="text-muted-foreground text-xs">
                      {roleDefault ? "Accordé par le rôle" : "Non accordé par le rôle"}
                      {override !== undefined
                        ? override
                          ? " · dérogation : accordé"
                          : " · dérogation : refusé"
                        : ""}
                    </span>
                  </div>

                  <form action={setUserPermissionFormAction} className="flex items-center gap-2">
                    <input type="hidden" name="userId" value={userId} />
                    <input type="hidden" name="permissionKey" value={permission} />
                    <input type="hidden" name="redirectTo" value={redirectTo} />
                    <select
                      name="state"
                      defaultValue={current}
                      aria-label={`Permission ${PERMISSION_LABELS[permission]}`}
                      className={SELECT_CLASS}
                    >
                      <option value="inherit">Hérité du rôle</option>
                      <option value="allow">Accorder</option>
                      <option value="deny">Refuser</option>
                    </select>
                    <Button type="submit" size="sm" variant="outline">
                      Appliquer
                    </Button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
