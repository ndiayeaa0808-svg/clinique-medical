"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type PatientPickerOption = {
  id: string;
  firstName: string;
  lastName: string;
  patientNumber: string;
  phone?: string | null;
};

export function PatientPicker({
  patients,
  value,
  onChange,
}: {
  patients: PatientPickerOption[];
  value: string;
  onChange: (patientId: string) => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return patients;
    return patients.filter((patient) =>
      [
        patient.firstName,
        patient.lastName,
        `${patient.firstName} ${patient.lastName}`,
        patient.patientNumber,
        patient.phone ?? "",
      ].some((field) => field.toLowerCase().includes(needle)),
    );
  }, [patients, query]);

  const selected = patients.find((patient) => patient.id === value) ?? null;

  return (
    <div className="grid gap-2">
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher un patient par nom, numéro ou téléphone"
          className="pl-8"
          aria-label="Rechercher un patient"
        />
      </div>
      <div className="max-h-60 overflow-y-auto rounded-md border" role="radiogroup" aria-label="Choisir un patient">
        {filtered.length === 0 ? (
          <p className="text-muted-foreground p-3 text-sm">Aucun patient trouvé.</p>
        ) : (
          <ul className="divide-y">
            {filtered.map((patient) => {
              const checked = patient.id === value;
              return (
                <li key={patient.id}>
                  <label
                    className={cn(
                      "hover:bg-accent flex cursor-pointer items-center gap-3 p-2.5 text-sm transition-colors",
                      checked && "bg-primary/5",
                    )}
                  >
                    <input
                      type="radio"
                      name="patient-choice"
                      value={patient.id}
                      checked={checked}
                      onChange={() => onChange(patient.id)}
                      className="accent-primary size-4"
                    />
                    <span className="grid min-w-0 gap-0.5">
                      <span className="font-medium">
                        {patient.firstName} {patient.lastName}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {patient.patientNumber}
                        {patient.phone ? ` · ${patient.phone}` : ""}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        {selected ? (
          <>
            Patient sélectionné :{" "}
            <span className="text-foreground font-medium">
              {selected.firstName} {selected.lastName}
            </span>
          </>
        ) : (
          "Sélectionnez un patient dans la liste ou recherchez-le."
        )}
      </p>
    </div>
  );
}
