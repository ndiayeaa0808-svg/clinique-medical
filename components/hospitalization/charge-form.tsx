"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { OfflineForm } from "@/components/shared/offline-form";
import {
  createServiceItemDraft,
  ServiceItemsEditor,
  serviceItemsTotal,
  type ServiceItemDraft,
  type ServiceOption,
} from "@/components/shared/service-items-editor";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatXof } from "@/lib/utils/format";

export function HospitalizationChargeForm({
  patientId,
  hospitalizationId,
  redirectTo,
  services,
}: {
  patientId: string;
  hospitalizationId: string;
  redirectTo: string;
  services: ServiceOption[];
}) {
  const [items, setItems] = useState<ServiceItemDraft[]>([createServiceItemDraft()]);
  const total = serviceItemsTotal(items);

  return (
    <OfflineForm
      operation="add_hospitalization_charge"
      label="Actes d'hospitalisation"
      className="grid gap-3 rounded-lg border p-3"
    >
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="hospitalizationId" value={hospitalizationId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />

      <div className="flex items-center gap-2 text-sm font-medium">
        <Plus className="text-primary size-4" />
        Ajouter des actes au séjour
      </div>

      <ServiceItemsEditor
        services={services}
        items={items}
        onChange={setItems}
        addLabel="Ajouter un acte"
      />

      <div className="bg-muted/40 flex items-center justify-between rounded-md border px-3 py-2 text-sm">
        <span className="text-muted-foreground">Total des actes à ajouter</span>
        <strong>{formatXof(total)}</strong>
      </div>

      <div className="grid gap-1">
        <Label htmlFor={`charge-note-${hospitalizationId}`}>Précision (optionnel)</Label>
        <Input
          id={`charge-note-${hospitalizationId}`}
          name="note"
          maxLength={300}
          placeholder="Ex. : perfusion 500 ml"
        />
      </div>

      <div>
        <SubmitButton size="sm" variant="outline" pendingLabel="Ajout…">
          <Plus className="size-4" />
          Ajouter les actes
        </SubmitButton>
      </div>
    </OfflineForm>
  );
}
