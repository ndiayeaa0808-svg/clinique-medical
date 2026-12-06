"use client";

import { useActionState } from "react";
import Link from "next/link";

import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createUserAction } from "@/lib/actions/admin-users";
import { ROLE_LABEL } from "@/lib/permissions/roles";
import { ADMIN_STAFF_ROLES, type CreateUserActionState } from "@/lib/validations/admin-users";

const initialState: CreateUserActionState = { status: "idle" };

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function UserCreateForm() {
  const [state, formAction, pending] = useActionState(createUserAction, initialState);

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
          <select id="role" name="role" defaultValue="receptionist" className={SELECT_CLASS}>
            {ADMIN_STAFF_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABEL[role]}
              </option>
            ))}
          </select>
          <FieldError id="role-error" messages={state.fieldErrors?.role} />
        </div>
      </div>

      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Création…" : "Créer le compte"}
      </Button>
    </form>
  );
}
