"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { resetUserPasswordAction } from "@/lib/actions/admin-users";
import type { CreateUserActionState } from "@/lib/validations/admin-users";

const initialState: CreateUserActionState = { status: "idle" };

export function UserResetPassword({ userId }: { userId: string }) {
  const [state, formAction, pending] = useActionState(resetUserPasswordAction, initialState);

  return (
    <div className="grid gap-3">
      {state.status === "error" && state.message ? (
        <FormAlert variant="error" message={state.message} />
      ) : null}
      {state.status === "success" && state.provisionalPassword ? (
        <div className="bg-muted/50 grid gap-1 rounded-md border p-3 text-sm">
          <span className="text-muted-foreground text-xs">Nouveau mot de passe provisoire</span>
          <code className="bg-background rounded border px-2 py-1 font-mono text-base">
            {state.provisionalPassword}
          </code>
          <span className="text-muted-foreground text-xs">
            Il ne sera plus affiché. Le collaborateur devra le changer à la prochaine connexion.
          </span>
        </div>
      ) : null}

      <form action={formAction}>
        <input type="hidden" name="userId" value={userId} />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          <KeyRound className="size-4" />
          {pending ? "Génération…" : "Réinitialiser le mot de passe"}
        </Button>
      </form>
    </div>
  );
}
