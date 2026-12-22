import { z } from "zod";

import { serviceItemInputSchema } from "@/lib/validations/service-items";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalUuid = z
  .string()
  .trim()
  .refine((value) => value === "" || uuidPattern.test(value), "Identifiant invalide")
  .optional()
  .or(z.literal(""));

export const issueQueueTicketSchema = z.object({
  patientId: z.string().trim().regex(uuidPattern, "Patient invalide"),
  doctorId: optionalUuid,
  appointmentId: optionalUuid,
  visitType: z.enum(["walk_in", "with_appointment"]).default("walk_in"),
  notes: z.string().trim().max(500, "Notes trop longues").optional().or(z.literal("")),
  items: z.array(serviceItemInputSchema).max(30, "Maximum 30 prestations").default([]),
});

export type IssueQueueTicketInput = z.infer<typeof issueQueueTicketSchema>;

export const queueTicketStatusSchema = z.enum([
  "called",
  "in_consultation",
  "completed",
  "cancelled",
  "no_show",
]);

export type QueueTicketStatusInput = z.infer<typeof queueTicketStatusSchema>;
