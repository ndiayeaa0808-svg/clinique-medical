"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/auth/types";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import {
  isStaffRole,
  pickPrimaryRole,
  roleForPath,
  ROLE_HOME,
} from "@/lib/permissions/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  clinicSignUpSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
} from "@/lib/validations/auth";

const CONFIG_ERROR =
  "Le service d'authentification n'est pas encore configuré. Contactez l'administrateur.";

function toFieldErrors(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function safeRedirectPath(value: string): string | null {
  if (!value.startsWith("/") || value.startsWith("//")) {
    return null;
  }
  return value;
}

/**
 * URL publique de l'application, déduite de la requête (fiable en production
 * même si NEXT_PUBLIC_APP_URL n'est pas défini sur l'hébergeur). Utile pour
 * construire le lien de retour des emails de réinitialisation.
 */
async function resolveAppBaseUrl(): Promise<string> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  if (!host) {
    return publicEnv.appUrl.replace(/\/$/, "");
  }
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = headerStore.get("x-forwarded-proto") ?? (isLocal ? "http" : "https");
  return `${proto}://${host}`;
}

export async function signInAction(
  _prevState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = signInSchema.safeParse({
    email: read(formData, "email"),
    password: read(formData, "password"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Veuillez corriger les champs du formulaire.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  if (!isSupabaseConfigured()) {
    return { status: "error", message: CONFIG_ERROR };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { status: "error", message: "Adresse email ou mot de passe incorrect." };
  }

  const { data: roleRows, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id)
    .eq("is_active", true);

  if (roleError) {
    return {
      status: "error",
      message: "Connexion réussie, mais votre rôle n'a pas pu être vérifié. Réessayez.",
    };
  }

  const role = pickPrimaryRole((roleRows ?? []).map((row) => row.role));
  if (!role) {
    return {
      status: "error",
      message: "Aucun accès n'est associé à ce compte. Contactez l'administrateur.",
    };
  }

  if (!isStaffRole(role)) {
    await supabase.auth.signOut();
    return {
      status: "error",
      message: "Cet espace est réservé au personnel autorisé.",
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("status, is_active, blocked_until, deleted_at, must_change_password")
    .eq("id", data.user.id)
    .maybeSingle();

  const isBlocked =
    !profile ||
    !profile.is_active ||
    profile.deleted_at !== null ||
    profile.status !== "active" ||
    (profile.blocked_until !== null && new Date(profile.blocked_until).getTime() > Date.now());

  if (isBlocked) {
    await supabase.auth.signOut();
    return {
      status: "error",
      message: "Ce compte est désactivé, bloqué ou suspendu. Contactez l'administration.",
    };
  }

  await supabase.rpc("touch_last_login");

  if (profile.must_change_password) {
    redirect("/changer-mot-de-passe");
  }

  const requested = safeRedirectPath(read(formData, "redirectTo"));
  const destination =
    requested && roleForPath(requested) === role ? requested : ROLE_HOME[role];

  redirect(destination);
}

export async function signUpClinicAction(
  _prevState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = clinicSignUpSchema.safeParse({
    clinicName: read(formData, "clinicName"),
    city: read(formData, "city"),
    firstName: read(formData, "firstName"),
    lastName: read(formData, "lastName"),
    email: read(formData, "email"),
    phone: read(formData, "phone"),
    password: read(formData, "password"),
    confirmPassword: read(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Veuillez corriger les champs du formulaire.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  if (!isSupabaseConfigured()) {
    return { status: "error", message: CONFIG_ERROR };
  }

  try {
    const admin = createAdminClient();

    const { data, error } = await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        phone: parsed.data.phone ? parsed.data.phone : null,
      },
    });

    if (error || !data.user) {
      const alreadyExists = (error?.message ?? "").toLowerCase().includes("already");
      return {
        status: "error",
        message: alreadyExists
          ? "Un compte existe déjà avec cette adresse email."
          : "La création du compte a échoué. Réessayez.",
      };
    }

    const { error: provisionError } = await admin.rpc("provision_clinic", {
      p_user_id: data.user.id,
      p_clinic_name: parsed.data.clinicName,
      p_slug: null,
      p_first_name: parsed.data.firstName,
      p_last_name: parsed.data.lastName,
      p_phone: parsed.data.phone ? parsed.data.phone : null,
      p_city: parsed.data.city ? parsed.data.city : null,
      p_country: null,
      p_timezone: null,
    });

    if (provisionError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return {
        status: "error",
        message: `La création de la clinique a échoué : ${provisionError.message}`,
      };
    }
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? `Inscription impossible : ${error.message}`
          : "Inscription impossible. Réessayez.",
    };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (signInError) {
    return {
      status: "success",
      message: "Votre clinique a été créée. Connectez-vous avec vos identifiants.",
    };
  }

  redirect("/admin");
}

export async function changeRequiredPasswordAction(
  _prevState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse({
    password: read(formData, "password"),
    confirmPassword: read(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Veuillez corriger les champs du formulaire.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  if (!isSupabaseConfigured()) {
    return { status: "error", message: CONFIG_ERROR };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "Session expirée. Reconnectez-vous." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      status: "error",
      message: "La mise à jour du mot de passe a échoué. Réessayez.",
    };
  }

  await supabase.from("profiles").update({ must_change_password: false }).eq("id", user.id);

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("is_active", true);

  const role = pickPrimaryRole((roleRows ?? []).map((row) => row.role));
  redirect(role ? ROLE_HOME[role] : "/connexion");
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/connexion");
}

export async function requestPasswordResetAction(
  _prevState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse({ email: read(formData, "email") });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Veuillez saisir une adresse email valide.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  if (!isSupabaseConfigured()) {
    return { status: "error", message: CONFIG_ERROR };
  }

  const supabase = await createClient();
  const baseUrl = await resolveAppBaseUrl();
  const callbackUrl = new URL(`${baseUrl}/api/auth/callback`);
  callbackUrl.searchParams.set("next", "/reinitialiser-mot-de-passe");

  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: callbackUrl.toString(),
  });

  return {
    status: "success",
    message:
      "Si un compte existe avec cette adresse, un email de réinitialisation vient d'être envoyé. Pensez à vérifier les indésirables.",
  };
}

export async function updatePasswordAction(
  _prevState: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse({
    password: read(formData, "password"),
    confirmPassword: read(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Veuillez corriger les champs du formulaire.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  if (!isSupabaseConfigured()) {
    return { status: "error", message: CONFIG_ERROR };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    return {
      status: "error",
      message:
        "La mise à jour du mot de passe a échoué. Le lien a peut-être expiré, demandez-en un nouveau.",
    };
  }

  if (user) {
    await supabase.from("profiles").update({ must_change_password: false }).eq("id", user.id);
  }

  // On ferme la session de récupération : l'utilisateur se reconnecte avec son
  // nouveau mot de passe, ce qui confirme que celui-ci fonctionne.
  await supabase.auth.signOut();

  redirect("/connexion?reset=success");
}
