"use client";

import { useState } from "react";
import { ClipboardPlus, Stethoscope, UserPlus } from "lucide-react";

import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guichetCheckInFormAction } from "@/lib/actions/reception";
import { formatXof } from "@/lib/utils/format";

type DoctorOption = { id: string; name: string };

export type GuichetService = {
  id: string;
  name: string;
  price_xof: number;
  doctors: DoctorOption[];
};

const SEX_OPTIONS = [
  { value: "unknown", label: "Non précisé" },
  { value: "F", label: "Féminin" },
  { value: "M", label: "Masculin" },
  { value: "other", label: "Autre" },
];

export function GuichetRegisterForm({ services }: { services: GuichetService[] }) {
  const [serviceId, setServiceId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const selected = services.find((service) => service.id === serviceId);

  function handleServiceChange(nextServiceId: string) {
    setServiceId(nextServiceId);
    const service = services.find((item) => item.id === nextServiceId);
    setDoctorId(service?.doctors[0]?.id ?? "");
  }

  if (services.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucune prestation active. Configurez le catalogue avant d&apos;enregistrer un arrivant.
      </p>
    );
  }

  return (
    <form action={guichetCheckInFormAction} className="grid gap-3" noValidate>
      <input type="hidden" name="patientType" value="permanent" />
      <input type="hidden" name="doctorId" value={doctorId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="guichet-first">Prénom *</Label>
          <Input id="guichet-first" name="firstName" required autoComplete="given-name" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="guichet-last">Nom *</Label>
          <Input id="guichet-last" name="lastName" required autoComplete="family-name" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="guichet-phone">Téléphone</Label>
          <Input
            id="guichet-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            placeholder="77 000 00 00"
            autoComplete="tel"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="guichet-email">Email</Label>
          <Input id="guichet-email" name="email" type="email" autoComplete="email" />
        </div>
      </div>
      <p className="text-muted-foreground -mt-1 text-xs">
        Renseignez au moins un téléphone ou un email.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="guichet-sex">Sexe</Label>
          <select
            id="guichet-sex"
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
          <Label htmlFor="guichet-dob">Date de naissance</Label>
          <Input id="guichet-dob" name="dateOfBirth" type="date" />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="guichet-service" className="flex items-center gap-1.5">
          <ClipboardPlus className="size-4" />
          Service à consulter *
        </Label>
        <select
          id="guichet-service"
          name="serviceId"
          required
          value={serviceId}
          onChange={(event) => handleServiceChange(event.target.value)}
          className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
        >
          <option value="" disabled>
            Choisir le service
          </option>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name} — {formatXof(service.price_xof)}
            </option>
          ))}
        </select>
      </div>

      {selected ? (
        <div className="bg-muted/40 rounded-lg border p-3 text-sm">
          <p className="text-muted-foreground text-xs">Service sélectionné</p>
          <p className="font-medium">{selected.name}</p>
          {selected.doctors.length > 0 ? (
            <p className="text-primary mt-1 flex items-center gap-1.5 text-sm font-medium">
              <Stethoscope className="size-4" />
              {selected.doctors.map((doctor) => doctor.name).join(", ")}
            </p>
          ) : (
            <p className="text-muted-foreground mt-1 text-xs">
              Aucun médecin enregistré pour ce service.
            </p>
          )}
          <p className="text-muted-foreground mt-1 text-xs">
            À encaisser : <strong>{formatXof(selected.price_xof)}</strong>
          </p>
        </div>
      ) : null}

      <SubmitButton pendingLabel="Enregistrement…" className="w-full sm:w-fit">
        <UserPlus className="size-4" />
        Enregistrer
      </SubmitButton>
    </form>
  );
}
