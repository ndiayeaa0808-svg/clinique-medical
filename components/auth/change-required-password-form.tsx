"use client";

import { useActionState } from "react";

import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeRequiredPasswordAction } from "@/lib/auth/actions";
import { initialActionResult } from "@/lib/auth/types";

export function ChangeRequiredPasswordForm() {
  const [state, formAction, pending] = useActionState(
    changeRequiredPasswordAction,
    initialActionResult,
  );

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {state.status === "error" && state.message ? (
        <FormAlert variant="error" message={state.message} />
      ) : null}

      <div className="grid gap-2">
        <Label htmlFor="password">Nouveau mot de passe</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={Boolean(state.fieldErrors?.password)}
          aria-describedby={
            state.fieldErrors?.password ? "password-error password-hint" : "password-hint"
          }
        />
        <FieldError id="password-error" messages={state.fieldErrors?.password} />
        <p id="password-hint" className="text-muted-foreground text-xs">
          Au moins 8 caractères.
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={Boolean(state.fieldErrors?.confirmPassword)}
          aria-describedby={
            state.fieldErrors?.confirmPassword ? "confirm-password-error" : undefined
          }
        />
        <FieldError id="confirm-password-error" messages={state.fieldErrors?.confirmPassword} />
      </div>

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Mise à jour…" : "Changer mon mot de passe"}
      </Button>
    </form>
  );
}
