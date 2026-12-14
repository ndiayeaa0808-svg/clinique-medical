"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, Search, UserRound } from "lucide-react";

import { Input } from "@/components/ui/input";
import type { UserRole } from "@/lib/permissions/roles";
import { formatXof } from "@/lib/utils/format";

type PatientResult = {
  id: string;
  first_name: string;
  last_name: string;
  patient_number: string;
};

type InvoiceResult = {
  id: string;
  invoice_number: string;
  total_xof: number;
  status: string;
};

type SearchResponse = {
  patients: PatientResult[];
  invoices: InvoiceResult[];
};

const EMPTY: SearchResponse = { patients: [], invoices: [] };

export function GlobalSearch({ role }: { role: UserRole }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResponse>(EMPTY);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(term)}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("search failed");
        }
        const data = (await response.json()) as Partial<SearchResponse>;
        setResults({
          patients: data.patients ?? [],
          invoices: data.invoices ?? [],
        });
        setOpen(true);
      } catch {
        if (!controller.signal.aborted) {
          setResults(EMPTY);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const patientHref = (id: string) =>
    role === "doctor" ? `/medecin/patients/${id}` : `/reception/patients/${id}`;
  const invoiceHref = (id: string) =>
    role === "admin" ? `/admin/factures/${id}` : `/reception/factures/${id}`;

  const term = query.trim();
  const activeResults = term.length >= 2 ? results : EMPTY;
  const showPanel = open && term.length >= 2;
  const isLoading = term.length >= 2 && loading;
  const isEmpty = activeResults.patients.length === 0 && activeResults.invoices.length === 0;

  return (
    <div ref={containerRef} className="relative hidden md:block">
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => {
            if (term.length >= 2) setOpen(true);
          }}
          placeholder="Rechercherâ€¦"
          aria-label="Recherche globale"
          className="w-56 pl-8 lg:w-72"
        />
      </div>

      {showPanel ? (
        <div className="bg-popover text-popover-foreground absolute top-full right-0 z-30 mt-1 w-80 rounded-md border shadow-lg">
          <div className="max-h-80 overflow-y-auto p-1">
            {isLoading ? (
              <p className="text-muted-foreground px-3 py-4 text-sm">Rechercheâ€¦</p>
            ) : isEmpty ? (
              <p className="text-muted-foreground px-3 py-4 text-sm">Aucun rÃ©sultat.</p>
            ) : (
              <>
                {activeResults.patients.length > 0 ? (
                  <section className="py-1">
                    <p className="text-muted-foreground px-3 py-1 text-[11px] font-semibold uppercase">
                      Patients
                    </p>
                    {activeResults.patients.map((patient) => (
                      <Link
                        key={patient.id}
                        href={patientHref(patient.id)}
                        onClick={() => setOpen(false)}
                        className="hover:bg-accent flex items-center gap-2 rounded-sm px-3 py-2 text-sm"
                      >
                        <UserRound className="text-muted-foreground size-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">
                          {patient.first_name} {patient.last_name}
                        </span>
                        <span className="text-muted-foreground shrink-0 text-xs">
                          {patient.patient_number}
                        </span>
                      </Link>
                    ))}
                  </section>
                ) : null}

                {activeResults.invoices.length > 0 ? (
                  <section className="border-t py-1">
                    <p className="text-muted-foreground px-3 py-1 text-[11px] font-semibold uppercase">
                      Factures
                    </p>
                    {activeResults.invoices.map((invoice) => (
                      <Link
                        key={invoice.id}
                        href={invoiceHref(invoice.id)}
                        onClick={() => setOpen(false)}
                        className="hover:bg-accent flex items-center gap-2 rounded-sm px-3 py-2 text-sm"
                      >
                        <FileText className="text-muted-foreground size-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{invoice.invoice_number}</span>
                        <span className="text-muted-foreground shrink-0 text-xs">
                          {formatXof(invoice.total_xof)}
                        </span>
                      </Link>
                    ))}
                  </section>
                ) : null}
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
