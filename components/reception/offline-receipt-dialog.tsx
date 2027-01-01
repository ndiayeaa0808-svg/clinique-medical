"use client";

import { useEffect } from "react";
import { Clock, Printer, ReceiptText, WifiOff, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PAYMENT_METHOD_LABEL } from "@/lib/billing/status";
import type { OfflineReceipt } from "@/lib/offline/receipts";
import type { PaymentMethod } from "@/types/database";
import { formatIsoDateLong, formatSlotTime, formatXof } from "@/lib/utils/format";

export function OfflineReceiptDialog({
  receipt,
  onClose,
}: {
  receipt: OfflineReceipt;
  onClose: () => void;
}) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.offlineReceiptPrint = "1";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      delete root.dataset.offlineReceiptPrint;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const remainingXof = Math.max(receipt.balanceBeforeXof - receipt.amountXof, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Reçu provisoire ${receipt.number}`}
      data-offline-receipt-overlay
      className="fixed inset-0 z-[120] overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:p-8"
    >
      <div className="mx-auto grid w-full max-w-md gap-4">
        <Card data-print-hide>
          <CardContent className="grid gap-3 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
                  <WifiOff className="size-4" aria-hidden="true" />
                </span>
                <div className="grid gap-0.5">
                  <p className="text-sm font-semibold">Reçu de paiement généré hors ligne</p>
                  <p className="text-muted-foreground text-xs">
                    Le numéro {receipt.number} est local à cet appareil. Le reçu officiel sera créé
                    automatiquement à la synchronisation de l&apos;encaissement.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Fermer"
                title="Fermer"
                onClick={onClose}
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => window.print()}>
                <Printer className="size-4" />
                Imprimer le reçu (80 mm)
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Fermer
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card
          data-offline-receipt-print-area
          className="print-area thermal-receipt mx-auto w-full max-w-sm"
        >
          <CardContent className="grid gap-4 py-6 text-sm print:p-0">
            <div className="grid gap-1 text-center">
              {receipt.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={receipt.logoUrl}
                  alt={receipt.clinicName || "Logo de la clinique"}
                  className="thermal-logo mx-auto mb-1 h-12 w-auto object-contain"
                />
              ) : null}
              <p className="font-semibold">{receipt.clinicName || "Clinique Médicale"}</p>
              <p className="text-muted-foreground text-xs">Reçu de paiement</p>
            </div>

            <div className="grid gap-1 border-y border-dashed py-3 text-center">
              <p className="text-muted-foreground flex items-center justify-center gap-1 text-xs tracking-wide uppercase">
                <ReceiptText className="size-3.5" />
                Reçu provisoire
              </p>
              <p className="font-semibold">{receipt.number}</p>
              <p className="text-muted-foreground text-xs">
                Hors ligne · provisoire · {formatSlotTime(receipt.createdAt)}
              </p>
              <p className="text-muted-foreground text-xs capitalize">
                {formatIsoDateLong(receipt.receiptDate)}
              </p>
            </div>

            <div className="grid gap-1">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Patient</span>
                <span className="text-right font-medium">{receipt.patientName}</span>
              </div>
              {receipt.patientNumber ? (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Dossier</span>
                  <span className="text-right font-medium">{receipt.patientNumber}</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Facture</span>
                <span className="text-right font-medium">
                  {receipt.invoiceNumber ?? "À attribuer à la synchronisation"}
                </span>
              </div>
              {receipt.doctorName ? (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Praticien</span>
                  <span className="text-right font-medium">{receipt.doctorName}</span>
                </div>
              ) : null}
            </div>

            {receipt.items.length > 0 ? (
              <ul className="grid gap-1 border-y border-dashed py-3">
                {receipt.items.map((item, index) => (
                  <li key={`${item.label}-${index}`} className="flex justify-between gap-3">
                    <span className="min-w-0">
                      {item.label}
                      <span className="text-muted-foreground"> × {item.quantity}</span>
                    </span>
                    <span className="shrink-0 font-medium">{formatXof(item.amountXof)}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="grid gap-2 rounded-lg border p-4">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Montant payé</span>
                <span className="font-semibold">{formatXof(receipt.amountXof)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Mode de paiement</span>
                <span className="font-medium">
                  {PAYMENT_METHOD_LABEL[receipt.method as PaymentMethod] ?? receipt.method}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Reste à payer</span>
                <span className="font-medium">{formatXof(remainingXof)}</span>
              </div>
              {receipt.totalXof !== null ? (
                <div className="text-muted-foreground flex justify-between gap-3 border-t pt-2 text-xs">
                  <span>Total facture</span>
                  <span>{formatXof(receipt.totalXof)}</span>
                </div>
              ) : null}
              {receipt.reference ? (
                <div className="text-muted-foreground flex justify-between gap-3 border-t pt-2 text-xs">
                  <span>Référence</span>
                  <span className="text-right">{receipt.reference}</span>
                </div>
              ) : null}
            </div>

            {receipt.notes ? (
              <p className="text-muted-foreground text-xs">Note : {receipt.notes}</p>
            ) : null}

            <p className="text-muted-foreground flex items-center justify-center gap-1 border-t border-dashed pt-3 text-center text-[11px]">
              <Clock className="size-3" />
              Merci de votre confiance. Ce reçu provisoire sera remplacé par le reçu officiel.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
