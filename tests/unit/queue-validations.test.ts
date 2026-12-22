import { describe, expect, it } from "vitest";

import { issueQueueTicketSchema, queueTicketStatusSchema } from "@/lib/validations/queue";

const uuid = "123e4567-e89b-12d3-a456-426614174000";
const uuid2 = "223e4567-e89b-12d3-a456-426614174000";

describe("issueQueueTicketSchema", () => {
  it("accepte un passage sans praticien ni prestation", () => {
    const result = issueQueueTicketSchema.safeParse({
      patientId: uuid,
      doctorId: "",
      visitType: "walk_in",
      notes: "",
      items: [],
    });
    expect(result.success).toBe(true);
  });

  it("accepte un passage avec praticien et plusieurs prestations", () => {
    const result = issueQueueTicketSchema.safeParse({
      patientId: uuid,
      doctorId: uuid,
      visitType: "with_appointment",
      notes: "Contrôle post-opératoire",
      items: [
        { serviceId: uuid, quantity: "1", unitPriceXof: "5000" },
        { serviceId: uuid2, quantity: "2", unitPriceXof: "2500" },
      ],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items).toHaveLength(2);
    }
  });

  it("rejette un patient invalide", () => {
    const result = issueQueueTicketSchema.safeParse({ patientId: "abc" });
    expect(result.success).toBe(false);
  });

  it("rejette un type de visite inconnu", () => {
    const result = issueQueueTicketSchema.safeParse({
      patientId: uuid,
      visitType: "emergency",
    });
    expect(result.success).toBe(false);
  });

  it("rejette des notes trop longues", () => {
    const result = issueQueueTicketSchema.safeParse({
      patientId: uuid,
      notes: "x".repeat(501),
    });
    expect(result.success).toBe(false);
  });
});

describe("queueTicketStatusSchema", () => {
  it("accepte les statuts de transition", () => {
    for (const status of ["called", "in_consultation", "completed", "cancelled", "no_show"]) {
      expect(queueTicketStatusSchema.safeParse(status).success).toBe(true);
    }
  });

  it("refuse le statut initial waiting", () => {
    expect(queueTicketStatusSchema.safeParse("waiting").success).toBe(false);
  });
});
