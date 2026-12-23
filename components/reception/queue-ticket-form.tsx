"use client";

import { useState } from "react";
import { TicketPlus } from "lucide-react";

import { OfflineForm } from "@/components/shared/offline-form";
import {
  createServiceItemDraft,
  ServiceItemsEditor,
  type ServiceItemDraft,
  type ServiceOption,
} from "@/components/shared/service-items-editor";
import { SubmitButton } from "@/components/shared/submit-button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type DoctorOption = { id: string; name: string };

export function QueueTicketForm({
  patientId,
  redirectTo,
  doctors,
  services,
}: {
  patientId: string;
  redirectTo: string;
  doctors: DoctorOption[];
  services: ServiceOption[];
}) {
  const [items, setItems] = useState<ServiceItemDraft[]>([createServiceItemDraft()]);
  const [formVersion, setFormVersion] = useState(0);

  function resetForm() {
    setItems([createServiceItemDraft()]);
    setFormVersion((version) => version + 1);
  }

  return (
    <OfflineForm
      key={formVersion}
      operation="issue_queue_ticket"
      label="Ticket d'accueil"
      className="grid gap-3"
      onQueued={resetForm}
    >
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor="ticket-visitType">Type de visite</Label>
          <select
            id="ticket-visitType"
            name="visitType"
            defaultValue="walk_in"
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
          >
            <option value="walk_in">Sans rendez-vous</option>
            <option value="with_appointment">Avec rendez-vous</option>
          </select>
        </div>

        <div className="grid gap-1">
          <Label htmlFor="ticket-doctorId">Praticien</Label>
          <select
            id="ticket-doctorId"
            name="doctorId"
            defaultValue=""
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
          >
            <option value="">Non précisé</option>
            {doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {doctor.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-2">
        <Label>Prestations / services demandés</Label>
        <ServiceItemsEditor
          services={services}
          items={items}
          onChange={setItems}
          optional
          addLabel="Ajouter un service"
        />
      </div>

      <div className="grid gap-1">
        <Label htmlFor="ticket-notes">Notes (optionnel)</Label>
        <Textarea
          id="ticket-notes"
          name="notes"
          rows={2}
          maxLength={500}
          placeholder="Ex. : vient pour un contrôle, urgence…"
        />
      </div>

      <SubmitButton pendingLabel="Génération…" className="w-fit">
        <TicketPlus className="size-4" />
        Générer le ticket
      </SubmitButton>
    </OfflineForm>
  );
}
