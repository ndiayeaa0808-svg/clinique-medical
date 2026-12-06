import { z } from "zod";

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).optional().or(z.literal(""));

const optionalUrl = z
  .string()
  .trim()
  .max(500, "URL trop longue")
  .refine((value) => value === "" || /^https?:\/\/\S+$/i.test(value), "URL invalide")
  .optional()
  .or(z.literal(""));

const slugField = z
  .string()
  .trim()
  .max(120, "Identifiant URL trop long")
  .refine(
    (value) => value === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
    "Identifiant URL invalide (minuscules, chiffres et tirets)",
  )
  .optional()
  .or(z.literal(""));

const statusField = z.enum(["draft", "published", "archived"]);

const seoFields = {
  seoTitle: optionalText(160, "Titre SEO trop long"),
  seoDescription: optionalText(320, "Description SEO trop longue"),
};

export const publicPageCreateSchema = z.object({
  title: z.string().trim().min(2, "Titre requis").max(160, "Titre trop long"),
  slug: slugField,
  content: z.string().max(20000, "Contenu trop volumineux").optional(),
  status: statusField,
  ogImage: optionalUrl,
  ...seoFields,
});

export const publicPageUpdateSchema = publicPageCreateSchema;

export const blogPostCreateSchema = z.object({
  title: z.string().trim().min(2, "Titre requis").max(160, "Titre trop long"),
  slug: slugField,
  excerpt: optionalText(300, "Accroche trop longue"),
  content: z.string().trim().min(20, "Contenu trop court").max(50000, "Contenu trop long"),
  coverUrl: optionalUrl,
  status: statusField,
  ...seoFields,
});

export const blogPostUpdateSchema = blogPostCreateSchema;

export type PublicPageInput = z.infer<typeof publicPageCreateSchema>;
export type BlogPostInput = z.infer<typeof blogPostCreateSchema>;
