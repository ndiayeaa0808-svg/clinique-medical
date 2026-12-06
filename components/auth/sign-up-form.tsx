"use client";

import { useActionState } from "react";
import Link from "next/link";

import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signUpClinicAction } from "@/lib/auth/actions";
import { initialActionResult } from "@/lib/auth/types";

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUpClinicAction, initialActionResult);

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {state.status === "error" && state.message ? (
        <FormAlert variant="error" message={state.message} />
      ) : null}
      {state.status === "success" && state.message ? (
        <FormAlert variant="success" message={state.message} />
      ) : null}

      <div className="grid gap-2">
        <Label htmlFor="clinicName">Nom de la clinique</Label>
        <Input
          id="clinicName"
          name="clinicName"
          autoComplete="organization"
          placeholder="Clinique de la Paix"
          required
          aria-invalid={Boolean(state.fieldErrors?.clinicName)}
          aria-describedby={state.fieldErrors?.clinicName ? "clinicName-error" : undefined}
        />
        <FieldError id="clinicName-error" messages={state.fieldErrors?.clinicName} />
      </div>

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

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="city">Ville (optionnel)</Label>
          <Input id="city" name="city" autoComplete="address-level2" maxLength={80} />
          <FieldError id="city-error" messages={state.fieldErrors?.city} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="phone">Téléphone (optionnel)</Label>
          <Input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={30} />
          <FieldError id="phone-error" messages={state.fieldErrors?.phone} />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="email">Adresse email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="vous@exemple.com"
          required
          aria-invalid={Boolean(state.fieldErrors?.email)}
          aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
        />
        <FieldError id="email-error" messages={state.fieldErrors?.email} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="password">Mot de passe</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={Boolean(state.fieldErrors?.password)}
            aria-describedby={state.fieldErrors?.password ? "password-error" : undefined}
          />
          <FieldError id="password-error" messages={state.fieldErrors?.password} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="confirmPassword">Confirmation</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={Boolean(state.fieldErrors?.confirmPassword)}
            aria-describedby={
              state.fieldErrors?.confirmPassword ? "confirmPassword-error" : undefined
            }
          />
          <FieldError
            id="confirmPassword-error"
            messages={state.fieldErrors?.confirmPassword}
          />
        </div>
      </div>

      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {pending ? "Création…" : "Créer ma clinique"}
      </Button>

      <p className="text-muted-foreground text-center text-sm">
        Vous deviendrez administrateur de votre clinique et pourrez créer les comptes de votre
        personnel.{" "}
        <Link href="/connexion" className="text-foreground underline-offset-4 hover:underline">
          Déjà inscrit ?
        </Link>
      </p>
    </form>
  );
}
