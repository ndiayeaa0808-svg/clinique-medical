"use client";

import { useState } from "react";
import { ClipboardPlus, UserPlus } from "lucide-react";

import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkInFormAction } from "@/lib/actions/reception";
import { formatXof } from "@/lib/utils/format";

type Service = { id: string; name: string; price_xof: number };

const SEX_OPTIONS = [
  { value: "unknown", label: "Non précisé" },
  { value: "F", label: "Féminin" },
  { value: "M", label: "Masculin" },
  { value: "other", label: "Autre" },
];

export function CheckInForm({ services }: { services: Service[] }) {
  const [serviceId, setServiceId] = useState("");
  const selected = services.find((service) => service.id === serviceId);

  if (services.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucune prestation active. Configurez le catalogue avant d&apos;enregistrer un arrivant.
      </p>
    );
  }

  return (
    <form action={checkInFormAction} className="grid gap-3" noValidate>
      <input type="hidden" name="patientType" value="permanent" />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="checkin-first">Prénom *</Label>
          <Input id="checkin-first" name="firstName" required autoComplete="given-name" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="checkin-last">Nom *</Label>
          <Input id="checkin-last" name="lastName" required autoComplete="family-name" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="checkin-phone">Téléphone</Label>
          <Input
            id="checkin-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            placeholder="77 000 00 00"
            autoComplete="tel"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="checkin-email">Email</Label>
          <Input id="checkin-email" name="email" type="email" autoComplete="email" />
        </div>
      </div>
      <p className="text-muted-foreground -mt-1 text-xs">
        Renseignez au moins un téléphone ou un email.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="checkin-sex">Sexe</Label>
          <select
            id="checkin-sex"
            name="sex"
            defaultValue="unknown"
            className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
          >
            {SEX_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="checkin-dob">Date de naissance</Label>
          <Input id="checkin-dob" name="dateOfBirth" type="date" />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="checkin-service" className="flex items-center gap-1.5">
          <ClipboardPlus className="size-4" />
          Prestation *
        </Label>
        <select
          id="checkin-service"
          name="serviceId"
          required
          value={serviceId}
          onChange={(event) => setServiceId(event.target.value)}
          className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
        >
          <option value="" disabled>
            Choisir la prestation prévue
          </option>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name} — {formatXof(service.price_xof)}
            </option>
          ))}
        </select>
        {selected ? (
          <p className="text-muted-foreground text-xs">
            À encaisser : <strong>{formatXof(selected.price_xof)}</strong> · le paiement peut se
            faire avant ou après la consultation.
          </p>
        ) : null}
      </div>

      <SubmitButton pendingLabel="Enregistrement…" className="w-full sm:w-fit">
        <UserPlus className="size-4" />
        Enregistrer et mettre en attente
      </SubmitButton>
    </form>
  );
}
