import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OfflineReceiptDialog } from "@/components/reception/offline-receipt-dialog";
import { OfflineTicketDialog } from "@/components/reception/offline-ticket-dialog";
import {
  getOfflineClinicLogo,
  prefetchOfflineClinicLogo,
} from "@/lib/offline/clinic-logo";
import { createOfflineReceipt } from "@/lib/offline/receipts";
import { createOfflineTicket } from "@/lib/offline/tickets";

const LOGO_URL = "https://res.cloudinary.com/demo/image/upload/logo.png";

function mockLogoResponse(blob: Blob, ok = true) {
  return vi.fn().mockResolvedValue({
    ok,
    blob: async () => blob,
  });
}

describe("logo de la clinique hors ligne", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("met le logo en cache sous forme de data URL puis le résout", async () => {
    const fetchMock = mockLogoResponse(new Blob(["logo"], { type: "image/png" }));
    vi.stubGlobal("fetch", fetchMock);

    await prefetchOfflineClinicLogo(LOGO_URL);

    expect(fetchMock).toHaveBeenCalledWith(
      LOGO_URL,
      expect.objectContaining({ mode: "cors" }),
    );
    const cached = getOfflineClinicLogo(LOGO_URL);
    expect(cached).toMatch(/^data:image\/png;base64,/);
    expect(getOfflineClinicLogo("https://example.com/autre.png")).toBeNull();
    expect(getOfflineClinicLogo(null)).toBeNull();
  });

  it("ignore un logo inaccessible ou trop volumineux", async () => {
    vi.stubGlobal("fetch", mockLogoResponse(new Blob(["x"]), false));
    await prefetchOfflineClinicLogo(LOGO_URL);
    expect(getOfflineClinicLogo(LOGO_URL)).toBeNull();

    const huge = new Blob([new Uint8Array(500 * 1024)]);
    vi.stubGlobal("fetch", mockLogoResponse(huge));
    await prefetchOfflineClinicLogo(LOGO_URL);
    expect(getOfflineClinicLogo(LOGO_URL)).toBeNull();
  });

  it("n'utilise que le logo mis en cache dans les tickets et reçus provisoires", async () => {
    vi.stubGlobal("fetch", mockLogoResponse(new Blob(["logo"], { type: "image/png" })));
    await prefetchOfflineClinicLogo(LOGO_URL);
    const cached = getOfflineClinicLogo(LOGO_URL);
    expect(cached).not.toBeNull();

    const ticket = createOfflineTicket({
      patientName: "Awa Diop",
      services: ["Consultation générale"],
      clinicName: "Clinique du Plateau",
      logoUrl: LOGO_URL,
    });
    expect(ticket.logoUrl).toBe(cached);

    const receipt = createOfflineReceipt({
      patientName: "Awa Diop",
      clinicName: "Clinique du Plateau",
      logoUrl: LOGO_URL,
      amountXof: 10_000,
    });
    expect(receipt.logoUrl).toBe(cached);

    const withoutCache = createOfflineTicket({
      patientName: "Moussa Ndiaye",
      services: [],
      clinicName: "Clinique du Plateau",
      logoUrl: "https://example.com/non-cache.png",
    });
    expect(withoutCache.logoUrl).toBeNull();
  });

  it("affiche le logo dans le ticket et le reçu provisoires", () => {
    const ticket = {
      ...createOfflineTicket({
        patientName: "Awa Diop",
        services: ["Consultation générale"],
      }),
      logoUrl: "data:image/png;base64,bG9nbw==",
    };
    const { unmount } = render(
      <OfflineTicketDialog ticket={ticket} onClose={() => undefined} />,
    );
    const ticketLogo = screen.getByRole("img", { name: /logo de la clinique/i });
    expect(ticketLogo).toHaveAttribute("src", ticket.logoUrl);
    unmount();

    const receipt = {
      ...createOfflineReceipt({
        patientName: "Awa Diop",
        amountXof: 10_000,
      }),
      logoUrl: "data:image/png;base64,bG9nbw==",
    };
    render(<OfflineReceiptDialog receipt={receipt} onClose={() => undefined} />);
    const receiptLogo = screen.getByRole("img", { name: /logo de la clinique/i });
    expect(receiptLogo).toHaveAttribute("src", receipt.logoUrl);
  });
});
