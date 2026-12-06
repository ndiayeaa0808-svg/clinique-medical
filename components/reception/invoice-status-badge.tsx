import { INVOICE_STATUS_CLASS, INVOICE_STATUS_LABEL } from "@/lib/billing/status";
import { cn } from "@/lib/utils";
import type { InvoiceStatus } from "@/types/database";

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        INVOICE_STATUS_CLASS[status],
      )}
    >
      {INVOICE_STATUS_LABEL[status]}
    </span>
  );
}
