import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { OfflinePendingInvoices } from "@/components/reception/offline-invoice-panels";
import {
  enqueueOfflineReceptionAction,
  refreshOfflineQueueFromStorage,
  removeOfflineQueueEntry,
} from "@/lib/offline/queue";
import { createOfflineTicket } from "@/lib/offline/tickets";

describe("factures hors ligne dans Factures & paiements", () => {
  beforeEach(() => {
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
  });

  it("affiche la facture provisoire puis la retire après synchronisation", async () => {
    const entry = enqueueOfflineReceptionAction({
      operation: "guichet_check_in",
      entries: [
        ["firstName", "Awa"],
        ["lastName", "Diop"],
        ["serviceId", "s1"],
        ["quantity", "1"],
        ["unitPriceXof", "10000"],
        ["paymentOption", "now"],
        ["paymentMethod", "cash"],
      ],
    });
    createOfflineTicket(
      {
        patientName: "Awa Diop",
        services: ["Consultation générale"],
      },
      entry.id,
    );

    render(<OfflinePendingInvoices />);

    expect(screen.getByText(/Factures enregistrées hors ligne/i)).toBeInTheDocument();
    expect(screen.getByText(/Ticket H-001/)).toBeInTheDocument();
    expect(screen.getByText("Awa Diop")).toBeInTheDocument();
    expect(screen.getByText("Consultation générale")).toBeInTheDocument();
    expect(screen.getAllByText(/10\s*000 FCFA/).length).toBeGreaterThan(0);
    expect(screen.getByText("Soldée")).toBeInTheDocument();

    act(() => {
      removeOfflineQueueEntry(entry.id);
    });

    await waitFor(() => {
      expect(screen.queryByText(/Factures enregistrées hors ligne/i)).not.toBeInTheDocument();
    });
  });
});
