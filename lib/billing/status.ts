import type {
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  ReceiptStatus,
} from "@/types/database";

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  unpaid: "Impayée",
  partially_paid: "Partiellement payée",
  paid: "Payée",
  cancelled: "Annulée",
  refunded: "Remboursée",
};

export const INVOICE_STATUS_CLASS: Record<InvoiceStatus, string> = {
  unpaid: "border-destructive/30 bg-destructive/10 text-destructive",
  partially_paid: "border-amber-500/30 bg-amber-500/10 text-amber-700",
  paid: "border-success/30 bg-success/10 text-success",
  cancelled: "border-muted-foreground/30 bg-muted text-muted-foreground",
  refunded: "border-muted-foreground/30 bg-muted text-muted-foreground",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Espèces",
  wave: "Wave",
  orange_money: "Orange Money",
  other: "Autre",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: "En attente",
  confirmed: "Confirmé",
  failed: "Échoué",
  refunded: "Remboursé",
};

export const RECEIPT_STATUS_LABEL: Record<ReceiptStatus, string> = {
  issued: "Émis",
  cancelled: "Annulé",
};

export const RECEIPT_STATUS_CLASS: Record<ReceiptStatus, string> = {
  issued: "border-success/30 bg-success/10 text-success",
  cancelled: "border-muted-foreground/30 bg-muted text-muted-foreground",
};
