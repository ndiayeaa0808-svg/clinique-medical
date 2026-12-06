import { z } from "zod";

export const contactStatusSchema = z.object({
  messageId: z.string().uuid("Message invalide"),
  status: z.enum(["new", "read", "replied", "archived"]),
});

export type ContactStatusInput = z.infer<typeof contactStatusSchema>;
