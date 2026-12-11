"use client";

import { useActionState, useState } from "react";
import Link from "next/link";

import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createUserAction } from "@/lib/actions/admin-users";
import { PERMISSION_GROUPS, PERMISSION_LABELS } from "@/lib/permissions/catalog";
import { ROLE_LABEL } from "@/lib/permissions/roles";
import { ADMIN_STAFF_ROLES, type CreateUserActionState } from "@/lib/validations/admin-users";
import { cn } from "@/lib/utils";

const initialState: CreateUserActionState = { status: "idle" };

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type StaffRole = (typeof ADMIN_STAFF_ROLES)[number];

export function UserCreateForm({
  rolePermissionDefaults,
  canManagePermissions,
}: {
  rolePermissionDefaults: Record<string, string[]>;
  canManagePermissions: boolean;
}) {
  const [state, formAction, pending] = useActionState(createUserAction, initialState);
  const [role, setRole] = useState<StaffRole>("receptionist");
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(rolePermissionDefaults.receptionist ?? []),
  );

  function toggleGroup(permissions: readonly string[]) {
    setSelected((current) => {
      const next = new Set(current);
      const allSelected = permissions.every((permission) => next.has(permission));
      for (const permission of permissions) {
        if (allSelected) {
          next.delete(permission);
        } else {
          next.add(permission);
        }
      }
      return next;
    });
  }

  function handleRoleChange(nextRole: StaffRole) {
    setRole(nextRole);
    setSelected(new Set(rolePermissionDefaults[nextRole] ?? []));
  }

  if (state.status === "success" && state.provisionalPassword) {
    return (
      <div className="grid gap-4">
        <FormAlert variant="success" message={state.message ?? "Compte créé."} />
        <div className="bg-muted/50 grid gap-1 rounded-md border p-4 text-sm">
          <span className="text-muted-foreground text-xs">Identifiant</span>
          <span className="font-medium">{state.createdEmail}</span>
          <span className="text-muted-foreground mt-2 text-xs">Mot de passe provisoire</span>
          <code className="bg-background rounded border px-2 py-1 font-mono text-base">
            {state.provisionalPassword}
          </code>
          <p className="text-muted-foreground mt-2 text-xs">
            Ce mot de passe ne sera plus affiché. Le collaborateur devra le changer à la première
            connexion.
          </p>
        </div>
        {state.createdUserId ? (
          <Button asChild variant="outline" className="w-fit">
            <Link href={`/admin/utilisateurs/${state.createdUserId}`}>Ouvrir la fiche</Link>
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {state.status === "error" && state.message ? (
        <FormAlert variant="error" message={state.message} />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="firstName">Prénom</Label>
          <Input
            id="firstName"
            name="firstName"
            autoComplete="given-name"
            required
            aria-invalid={Boolean(state.fieldErrors?.firstName)}
            aria-describedby={state.fieldErrors?.firstName ? "firstName-error" : undefined}
          />
          <FieldError id="firstName-error" messages={state.fieldErrors?.firstName} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="lastName">Nom</Label>
          <Input
            id="lastName"
            name="lastName"
            autoComplete="family-name"
            required
            aria-invalid={Boolean(state.fieldErrors?.lastName)}
            aria-describedby={state.fieldErrors?.lastName ? "lastName-error" : undefined}
          />
          <FieldError id="lastName-error" messages={state.fieldErrors?.lastName} />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="email">Adresse email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={Boolean(state.fieldErrors?.email)}
          aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
        />
        <FieldError id="email-error" messages={state.fieldErrors?.email} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="phone">Téléphone (optionnel)</Label>
          <Input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={30} />
          <FieldError id="phone-error" messages={state.fieldErrors?.phone} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="role">Rôle principal</Label>
          <select
            id="role"
            name="role"
            value={role}
            onChange={(event) => handleRoleChange(event.target.value as StaffRole)}
            className={SELECT_CLASS}
          >
            {ADMIN_STAFF_ROLES.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABEL[option]}
              </option>
            ))}
          </select>
          <FieldError id="role-error" messages={state.fieldErrors?.role} />
        </div>
      </div>

      {canManagePermissions ? (
        <section className="grid gap-3">
          <input type="hidden" name="permissionsManaged" value="true" />
          <div className="grid gap-1">
            <h2 className="text-sm font-semibold">Onglets et modules autorisés</h2>
            <p className="text-muted-foreground text-xs">
              Cochez les modules auxquels ce compte doit accéder. Chaque module ouvre ou ferme
              toutes les actions associées. Les accès du rôle sont pré-cochés.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {PERMISSION_GROUPS.map((group) => {
              const allSelected = group.permissions.every((permission) => selected.has(permission));
              const someSelected = group.permissions.some((permission) => selected.has(permission));

              return (
                <label
                  key={group.key}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                    allSelected ? "border-primary/60 bg-primary/5" : "hover:bg-muted/40",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => toggleGroup(group.permissions)}
                    className="accent-primary mt-0.5 size-4"
                  />
                  <span className="grid gap-1">
                    <span className="text-sm font-medium">{group.label}</span>
                    <span className="text-muted-foreground text-xs">
                      {group.permissions.map((permission) => PERMISSION_LABELS[permission]).join(" · ")}
                    </span>
                    {someSelected && !allSelected ? (
                      <span className="text-xs font-medium text-amber-600">
                        Accès partiel hérité du rôle
                      </span>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
          {Array.from(selected).map((permission) => (
            <input key={permission} type="hidden" name="permissions" value={permission} />
          ))}
        </section>
      ) : (
        <p className="text-muted-foreground text-sm">
          Les permissions par défaut du rôle seront appliquées. La personnalisation nécessite la
          permission « Gérer les permissions ».
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Création…" : "Créer le compte"}
      </Button>
    </form>
  );
}
