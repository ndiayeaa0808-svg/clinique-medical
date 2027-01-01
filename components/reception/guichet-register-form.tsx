"use client";

import { useEffect, useState } from "react";
import { ClipboardPlus, UserPlus } from "lucide-react";

import { OfflineReceiptDialog } from "@/components/reception/offline-receipt-dialog";
import { OfflineTicketDialog } from "@/components/reception/offline-ticket-dialog";
import { OfflineForm } from "@/components/shared/offline-form";
import {
  createServiceItemDraft,
  ServiceItemsEditor,
  serviceItemsTotal,
  selectedServiceForItem,
  type ServiceItemDraft,
} from "@/components/shared/service-items-editor";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { prefetchOfflineClinicLogo } from "@/lib/offline/clinic-logo";
import {
  buildOfflineReceiptDraft,
  type OfflineReceipt,
  type OfflineReceiptItem,
} from "@/lib/offline/receipts";
import type { OfflineTicket } from "@/lib/offline/tickets";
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

const PAYMENT_METHODS = [
  { value: "cash", label: "Espèces" },
  { value: "wave", label: "Wave" },
  { value: "orange_money", label: "Orange Money" },
  { value: "other", label: "Autre" },
] as const;

export function GuichetRegisterForm({
  services,
  clinicName,
  clinicLogoUrl,
}: {
  services: GuichetService[];
  clinicName?: string | null;
  clinicLogoUrl?: string | null;
}) {
  const [items, setItems] = useState<ServiceItemDraft[]>([createServiceItemDraft()]);
  const [paymentOption, setPaymentOption] = useState<"now" | "later">("now");
  const [formVersion, setFormVersion] = useState(0);
  const [offlineTicket, setOfflineTicket] = useState<OfflineTicket | null>(null);
  const [offlineReceipt, setOfflineReceipt] = useState<OfflineReceipt | null>(null);
  const [lastOfflineTicket, setLastOfflineTicket] = useState<OfflineTicket | null>(null);
  const [lastOfflineReceipt, setLastOfflineReceipt] = useState<OfflineReceipt | null>(null);

  useEffect(() => {
    void prefetchOfflineClinicLogo(clinicLogoUrl);
  }, [clinicLogoUrl]);

  function handleOfflineTicket(ticket: OfflineTicket) {
    setOfflineTicket(ticket);
    setLastOfflineTicket(ticket);
    setLastOfflineReceipt(null);
  }

  function handleOfflineReceipt(receipt: OfflineReceipt) {
    setOfflineReceipt(receipt);
    setLastOfflineReceipt(receipt);
  }
  const total = serviceItemsTotal(items);
  const primaryService = items
    .map((item) => selectedServiceForItem(item, services))
    .find((service): service is GuichetService => Boolean(service));
  const doctorId = primaryService?.doctors[0]?.id ?? "";

  if (services.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Aucune prestation active. Configurez le catalogue avant d&apos;enregistrer un arrivant.
      </p>
    );
  }

  function resetForm() {
    setItems([createServiceItemDraft()]);
    setPaymentOption("now");
    setFormVersion((version) => version + 1);
  }

  function buildOfflineTicket(formData: FormData) {
    const patientName = ["firstName", "lastName"]
      .map((field) => String(formData.get(field) ?? "").trim())
      .filter(Boolean)
      .join(" ");
    if (!patientName) {
      return null;
    }
    const selectedServiceLabels = items.flatMap((item) => {
      const service = selectedServiceForItem(item, services);
      if (!service) {
        return [];
      }
      const quantity = Math.max(1, Math.trunc(Number(item.quantity) || 1));
      return [quantity > 1 ? `${service.name} ×${quantity}` : service.name];
    });
    return {
      patientName,
      services: selectedServiceLabels,
      doctorName: primaryService?.doctors[0]?.name ?? null,
      visitType: "walk_in",
      clinicName: clinicName ?? null,
      logoUrl: clinicLogoUrl ?? null,
    };
  }

  function validateGuichetForm(formData: FormData): string | null {
    const email = String(formData.get("email") ?? "").trim();
    if (!email) {
      return null;
    }
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? null
      : "Email invalide. Saisissez une adresse comme nom@exemple.com ou laissez le champ vide.";
  }

  function buildOfflineReceipt(formData: FormData) {
    if (String(formData.get("paymentOption") ?? paymentOption) !== "now") {
      return null;
    }
    const patientName = ["firstName", "lastName"]
      .map((field) => String(formData.get(field) ?? "").trim())
      .filter(Boolean)
      .join(" ");
    if (!patientName) {
      return null;
    }
    const receiptItems: OfflineReceiptItem[] = items.flatMap((item) => {
      const service = selectedServiceForItem(item, services);
      if (!service) {
        return [];
      }
      const quantity = Math.max(1, Math.trunc(Number(item.quantity) || 1));
      const unitPrice = Number(item.unitPriceXof);
      const lineTotal =
        quantity * (Number.isFinite(unitPrice) ? Math.max(0, Math.trunc(unitPrice)) : 0);
      return [
        {
          label: service.name,
          quantity,
          amountXof: lineTotal,
        },
      ];
    });
    const receiptTotal = receiptItems.reduce((sum, item) => sum + item.amountXof, 0);
    if (receiptTotal <= 0) {
      return null;
    }
    return buildOfflineReceiptDraft(formData, {
      patientName,
      doctorName: primaryService?.doctors[0]?.name ?? null,
      clinicName: clinicName ?? null,
      logoUrl: clinicLogoUrl ?? null,
      items: receiptItems,
      totalXof: receiptTotal,
      balanceBeforeXof: receiptTotal,
      amountXof: receiptTotal,
      method: String(formData.get("paymentMethod") ?? "cash"),
    });
  }

  return (
    <>
      {!offlineTicket && !offlineReceipt && (lastOfflineTicket || lastOfflineReceipt) ? (
        <div
          data-print-hide
          className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs"
        >
          <span>Dernier enregistrement hors ligne :</span>
          {lastOfflineTicket ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOfflineTicket(lastOfflineTicket)}
            >
              Ticket {lastOfflineTicket.number}
            </Button>
          ) : null}
          {lastOfflineReceipt ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOfflineReceipt(lastOfflineReceipt)}
            >
              Reçu {lastOfflineReceipt.number}
            </Button>
          ) : null}
        </div>
      ) : null}
      <OfflineForm
        key={formVersion}
        operation="guichet_check_in"
        label="Enregistrement de l'arrivant"
        className="grid gap-3"
        noValidate
        onQueued={resetForm}
        validate={validateGuichetForm}
        buildOfflineTicket={buildOfflineTicket}
        onOfflineTicket={handleOfflineTicket}
        buildOfflineReceipt={buildOfflineReceipt}
        onOfflineReceipt={handleOfflineReceipt}
      >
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

        <div className="grid gap-2">
          <Label className="flex items-center gap-1.5">
            <ClipboardPlus className="size-4" />
            Prestations à consulter *
          </Label>
          <ServiceItemsEditor
            services={services}
            items={items}
            onChange={setItems}
            addLabel="Ajouter un service"
          />
        </div>

        {primaryService?.doctors.length ? (
          <p className="text-muted-foreground text-xs">
            Praticien associé au premier service :{" "}
            {primaryService.doctors.map((d) => d.name).join(", ")}
          </p>
        ) : null}

        <div className="bg-muted/40 flex items-center justify-between rounded-md border px-3 py-2 text-sm">
          <span className="text-muted-foreground">Montant total à régler</span>
          <strong>{formatXof(total)}</strong>
        </div>

        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Règlement</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm transition-colors ${
                paymentOption === "now" ? "border-primary bg-primary/5" : "hover:bg-accent"
              }`}
            >
              <input
                type="radio"
                name="paymentOption"
                value="now"
                checked={paymentOption === "now"}
                onChange={() => setPaymentOption("now")}
                className="accent-primary mt-0.5"
              />
              <span className="grid gap-0.5">
                <span className="font-medium">Encaisser maintenant</span>
                <span className="text-muted-foreground text-xs">
                  Le paiement est enregistré à l&apos;enregistrement.
                </span>
              </span>
            </label>
            <label
              className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm transition-colors ${
                paymentOption === "later" ? "border-primary bg-primary/5" : "hover:bg-accent"
              }`}
            >
              <input
                type="radio"
                name="paymentOption"
                value="later"
                checked={paymentOption === "later"}
                onChange={() => setPaymentOption("later")}
                className="accent-primary mt-0.5"
              />
              <span className="grid gap-0.5">
                <span className="font-medium">Encaisser plus tard</span>
                <span className="text-muted-foreground text-xs">
                  La facture reste à régler, encaissable ensuite.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        {paymentOption === "now" ? (
          <div className="grid gap-1.5">
            <Label htmlFor="guichet-method">Moyen de paiement</Label>
            <select
              id="guichet-method"
              name="paymentMethod"
              defaultValue="cash"
              className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
            >
              {PAYMENT_METHODS.map((method) => (
                <option key={method.value} value={method.value}>
                  {method.label}
                </option>
              ))}
            </select>
            <p className="text-muted-foreground text-xs">
              Montant encaissé : <strong>{formatXof(total)}</strong>.
            </p>
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            La facture restera impayée. Vous pourrez l&apos;encaisser depuis le reçu ou le dossier
            du patient.
          </p>
        )}

        <SubmitButton pendingLabel="Enregistrement…" className="w-full sm:w-fit">
          <UserPlus className="size-4" />
          {paymentOption === "now" ? "Enregistrer et encaisser" : "Enregistrer"}
        </SubmitButton>
      </OfflineForm>
      {offlineTicket ? (
        <OfflineTicketDialog
          ticket={offlineTicket}
          onClose={() => {
            setOfflineTicket(null);
            setOfflineReceipt(null);
          }}
          onNext={offlineReceipt ? () => setOfflineTicket(null) : undefined}
          nextLabel={offlineReceipt ? "Suivant : reçu de paiement" : undefined}
        />
      ) : offlineReceipt ? (
        <OfflineReceiptDialog receipt={offlineReceipt} onClose={() => setOfflineReceipt(null)} />
      ) : null}
    </>
  );
}
