import { z } from "zod";

export const serviceUuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const serviceItemInputSchema = z.object({
  serviceId: z.string().trim().regex(serviceUuidPattern, "Prestation invalide"),
  quantity: z.preprocess(
    (value) => (value === "" || value === undefined || value === null ? 1 : value),
    z.coerce
      .number({ message: "Quantité invalide" })
      .int("Quantité invalide")
      .min(1, "Quantité minimale : 1")
      .max(100, "Quantité maximale : 100"),
  ),
  unitPriceXof: z.preprocess(
    (value) => (value === "" || value === undefined || value === null ? undefined : value),
    z.coerce
      .number({ message: "Prix unitaire invalide" })
      .int("Prix unitaire invalide")
      .min(0, "Le prix unitaire ne peut pas être négatif")
      .max(10_000_000, "Prix unitaire trop élevé"),
  ),
});

export const serviceItemsSchema = z
  .array(serviceItemInputSchema)
  .min(1, "Selectionnez au moins une prestation.")
  .max(30, "Selectionnez au maximum 30 prestations.");

export type ServiceItemInput = z.infer<typeof serviceItemInputSchema>;

export function readServiceItemsFromFormData(formData: FormData): unknown[] {
  const serviceIds = formData.getAll("serviceId").map((value) => String(value));
  const quantities = formData.getAll("quantity").map((value) => String(value));
  const unitPrices = formData.getAll("unitPriceXof").map((value) => String(value));

  return serviceIds
    .map((serviceId, index) => ({
      serviceId,
      quantity: quantities[index] ?? "1",
      unitPriceXof: unitPrices[index] ?? "",
    }))
    .filter((item) => item.serviceId.trim() !== "");
}

export function toDatabaseServiceItems(items: ServiceItemInput[]) {
  return items.map((item) => ({
    service_id: item.serviceId,
    quantity: item.quantity,
    unit_price_xof: item.unitPriceXof,
  }));
}
