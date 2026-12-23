"use client";

import { useState } from "react";
import Link from "next/link";
import { Save } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { OfflineForm } from "@/components/shared/offline-form";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatXof } from "@/lib/utils/format";
import type { InvoiceItemRow, InvoiceRow } from "@/types/database";

type EditableItem = {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
};

export function InvoiceEditForm({
  invoice,
  items,
  basePath = "/reception/factures",
}: {
  invoice: InvoiceRow;
  items: InvoiceItemRow[];
  /** Préfixe de route pour les redirections (réception ou administration). */
  basePath?: string;
}) {
  const [rows, setRows] = useState<EditableItem[]>(() =>
    items.map((item) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unit_price_xof,
    })),
  );
  const [discount, setDiscount] = useState(invoice.discount_xof);

  const subtotal = rows.reduce((sum, row) => sum + row.quantity * row.unitPrice, 0);
  const total = Math.max(subtotal - discount, 0);
  const balance = total - invoice.amount_paid_xof;
  const invalidRows = rows.some((row) => row.quantity < 1 || row.unitPrice < 0);
  const invalidTotal = total < invoice.amount_paid_xof;
  const invalid = invalidRows || invalidTotal;

  function updateRow(id: string, patch: Partial<EditableItem>) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  }

  return (
    <OfflineForm
      operation="update_invoice"
      label="Modification de facture"
      className="grid gap-4"
      noValidate
    >
      <input type="hidden" name="invoiceId" value={invoice.id} />
      <input
        type="hidden"
        name="redirectTo"
        value={`${basePath}/${invoice.id}`}
      />

      <div className="grid gap-3">
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_110px_140px_120px] sm:items-end"
          >
            <input type="hidden" name="itemId" value={row.id} />
            <div className="grid gap-1">
              <span className="text-muted-foreground text-xs">Prestation</span>
              <span className="text-sm font-medium">{row.description}</span>
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`quantity-${row.id}`}>Quantité</Label>
              <Input
                id={`quantity-${row.id}`}
                name="quantity"
                type="number"
                min={1}
                max={1000}
                step={1}
                value={row.quantity}
                onChange={(event) =>
                  updateRow(row.id, { quantity: Number(event.target.value) || 0 })
                }
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor={`unit-price-${row.id}`}>Prix unitaire (XOF)</Label>
              <Input
                id={`unit-price-${row.id}`}
                name="unitPriceXof"
                type="number"
                min={0}
                max={100000000}
                step={1}
                value={row.unitPrice}
                onChange={(event) =>
                  updateRow(row.id, { unitPrice: Number(event.target.value) || 0 })
                }
                required
              />
            </div>
            <div className="grid gap-0.5 sm:text-right">
              <span className="text-muted-foreground text-xs">Total ligne</span>
              <span className="text-sm font-medium">
                {formatXof(row.quantity * row.unitPrice)}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="discountXof">Remise (XOF)</Label>
          <Input
            id="discountXof"
            name="discountXof"
            type="number"
            min={0}
            max={10000000}
            step={1}
            value={discount}
            onChange={(event) => setDiscount(Number(event.target.value) || 0)}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="pin">Code PIN de sécurité</Label>
          <Input
            id="pin"
            name="pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            minLength={4}
            maxLength={6}
            pattern="\d{4,6}"
            placeholder="4 à 6 chiffres"
            required
          />
        </div>
      </div>

      <dl className="grid gap-1 rounded-lg border p-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Sous-total</dt>
          <dd>{formatXof(subtotal)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Remise</dt>
          <dd>-{formatXof(discount)}</dd>
        </div>
        <div className="flex justify-between font-medium">
          <dt>Nouveau total</dt>
          <dd>{formatXof(total)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Déjà payé</dt>
          <dd>{formatXof(invoice.amount_paid_xof)}</dd>
        </div>
        <div className="flex justify-between font-semibold">
          <dt>{balance >= 0 ? "Reste à payer" : "Trop-perçu"}</dt>
          <dd>{formatXof(Math.abs(balance))}</dd>
        </div>
      </dl>

      {invalidTotal ? (
        <FormAlert
          variant="error"
          message="Le nouveau total ne peut pas être inférieur aux paiements déjà encaissés."
        />
      ) : null}
      {invalidRows ? (
        <FormAlert
          variant="error"
          message="Chaque ligne doit avoir une quantité positive et un prix valide."
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton disabled={invalid} pendingLabel="Enregistrement…">
          <Save className="size-4" />
          Enregistrer les modifications
        </SubmitButton>
        <Button asChild type="button" variant="outline">
          <Link href={`${basePath}/${invoice.id}`}>Annuler</Link>
        </Button>
      </div>
    </OfflineForm>
  );
}
