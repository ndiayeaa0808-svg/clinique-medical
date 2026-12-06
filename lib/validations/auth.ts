import { z } from "zod";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emailField = z
  .string()
  .trim()
  .min(1, "L'adresse email est requise")
  .regex(emailPattern, "Adresse email invalide")
  .transform((value) => value.toLowerCase());

export const passwordField = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères")
  .max(72, "Le mot de passe ne peut pas dépasser 72 caractères");

export const phoneField = z
  .string()
  .trim()
  .max(30, "Numéro de téléphone trop long")
  .optional()
  .or(z.literal(""));

export const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Le mot de passe est requis"),
});

export const signUpSchema = z
  .object({
    firstName: z.string().trim().min(2, "Le prénom est requis"),
    lastName: z.string().trim().min(2, "Le nom est requis"),
    email: emailField,
    phone: phoneField,
    password: passwordField,
    confirmPassword: z.string().min(1, "Veuillez confirmer le mot de passe"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

export const clinicSignUpSchema = z
  .object({
    clinicName: z
      .string()
      .trim()
      .min(2, "Le nom de la clinique est requis")
      .max(120, "Le nom de la clinique est trop long"),
    city: z.string().trim().max(80, "Ville trop longue").optional().or(z.literal("")),
    firstName: z.string().trim().min(2, "Le prénom est requis"),
    lastName: z.string().trim().min(2, "Le nom est requis"),
    email: emailField,
    phone: phoneField,
    password: passwordField,
    confirmPassword: z.string().min(1, "Veuillez confirmer le mot de passe"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export const resetPasswordSchema = z
  .object({
    password: passwordField,
    confirmPassword: z.string().min(1, "Veuillez confirmer le mot de passe"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ClinicSignUpInput = z.infer<typeof clinicSignUpSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
