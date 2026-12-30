import { render, screen, waitFor, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LivePendingNumber } from "@/components/reception/live-offline-metrics";
import { LiveCompactQueueList, type QueueTicketView } from "@/components/reception/live-queue-tickets";
import { LiveQueueCount } from "@/components/reception/live-queue-summary";
import { OfflineForm } from "@/components/shared/offline-form";
import { addDaysToIsoDate, formatXof, todayInDakar } from "@/lib/utils/format";
import {
  clearOfflineQueue,
  flushOfflineQueue,
  getOfflineQueueSnapshot,
  refreshOfflineQueueFromStorage,
} from "@/lib/offline/queue";
import {
  clearOfflineTickets,
  listOfflineTickets,
} from "@/lib/offline/tickets";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value,
  });
}

const today = todayInDakar();
const todayRange = { startDate: today, endDate: addDaysToIsoDate(today, 1) };

function ScenarioView({ serverTickets = [] }: { serverTickets?: QueueTicketView[] }) {
  return (
    <div>
      <div data-testid="queue-count">
        <LiveQueueCount base={0} startDate={todayRange.startDate} endDate={todayRange.endDate} />
      </div>
      <div data-testid="open-invoices">
        <LivePendingNumber base={0} metric="openInvoices" range={todayRange} />
      </div>
      <div data-testid="outstanding">
        <LivePendingNumber base={0} metric="outstanding" format="xof" range={todayRange} />
      </div>
      <LivePendingNumber base={0} metric="revenue" format="xof" range={todayRange} />
      <div data-testid="list">
        <LiveCompactQueueList
          tickets={serverTickets}
          secondaryField="service"
          emptyVariant="text"
          emptyTitle="Aucun patient en attente."
          limit={10}
        />
      </div>
      {[1, 2, 3, 4, 5].map((index) => (
        <OfflineForm
          key={index}
          operation="guichet_check_in"
          label={`Arrivant ${index}`}
          data-testid={`form-${index}`}
          onOfflineTicket={() => undefined}
          buildOfflineTicket={(formData) => ({
            patientName: String(formData.get("firstName") ?? "Patient"),
            services: ["Consultation générale"],
            visitType: "walk_in",
          })}
        >
          <input type="hidden" name="firstName" value={`Patient ${index}`} />
          <input type="hidden" name="serviceId" value="service-1" />
          <input type="hidden" name="quantity" value="1" />
          <input type="hidden" name="unitPriceXof" value="5000" />
          <input type="hidden" name="paymentOption" value="later" />
          <button type="submit">Créer {index}</button>
        </OfflineForm>
      ))}
    </div>
  );
}

describe("scénario hors ligne complet : 5 arrivants créés sans réseau", () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearOfflineQueue();
    clearOfflineTickets();
    refreshOfflineQueueFromStorage();
    setOnline(false);
    router.push.mockReset();
    router.refresh.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    clearOfflineQueue();
    clearOfflineTickets();
    setOnline(true);
  });

  it("affiche immédiatement les 5 tickets et les compteurs, persiste après réouverture puis synchronise sans doublon", async () => {
    const user = userEvent.setup();
    const view = render(<ScenarioView />);

    expect(screen.getByText("Aucun patient en attente.")).toBeInTheDocument();

    for (let index = 1; index <= 5; index += 1) {
      await user.click(screen.getByRole("button", { name: `Créer ${index}` }));
    }

    const list = within(screen.getByTestId("list"));
    for (let index = 1; index <= 5; index += 1) {
      expect(list.getByText(`H-00${index}`)).toBeInTheDocument();
      expect(list.getByText(`Patient ${index}`)).toBeInTheDocument();
    }
    expect(list.getAllByText("Hors ligne")).toHaveLength(5);
    expect(screen.getByTestId("queue-count")).toHaveTextContent("5");
    expect(screen.getByTestId("open-invoices")).toHaveTextContent("5");
    expect(screen.getByTestId("outstanding")).toHaveTextContent(
      new RegExp(formatXof(25_000).replace(/\s/g, "\\s")),
    );
    expect(getOfflineQueueSnapshot()).toHaveLength(5);

    const entries = getOfflineQueueSnapshot();

    // Fermeture puis réouverture de l'application (déconnexion hors ligne).
    view.unmount();
    refreshOfflineQueueFromStorage();
    const reopened = render(<ScenarioView />);

    const reopenedList = within(screen.getByTestId("list"));
    for (let index = 1; index <= 5; index += 1) {
      expect(reopenedList.getByText(`H-00${index}`)).toBeInTheDocument();
    }
    expect(reopenedList.getAllByText("Hors ligne")).toHaveLength(5);
    expect(screen.getByTestId("queue-count")).toHaveTextContent("5");
    expect(screen.getByTestId("open-invoices")).toHaveTextContent("5");

    // Rétablissement du réseau : le serveur confirme les 5 actions, sans doublon.
    setOnline(true);
    const serverIds = entries.map(
      (_, index) => `22222222-2222-4222-8222-22222222222${index}`,
    );
    const serverIdByEntry = new Map(entries.map((entry, index) => [entry.id, serverIds[index]]));
    const fetchMock = vi.fn(async (_input: string, init?: { body?: string }) => {
      const payload = JSON.parse(String(init?.body)) as { requestId: string };
      const ticketId = serverIdByEntry.get(payload.requestId) ?? serverIds[0];
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          redirectTo: `/reception/guichet/etape-2?patientId=p1&facture=f1&ticket=${ticketId}`,
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    let summary: Awaited<ReturnType<typeof flushOfflineQueue>> | undefined;
    await act(async () => {
      summary = await flushOfflineQueue({ force: true });
    });

    expect(summary?.synced).toBe(5);
    expect(summary?.failed).toBe(0);
    expect(getOfflineQueueSnapshot()).toHaveLength(0);
    const storedTickets = listOfflineTickets();
    expect(storedTickets).toHaveLength(5);
    expect(storedTickets.every((ticket) => ticket.status === "synced")).toBe(true);
    expect(storedTickets.map((ticket) => ticket.serverTicketId)).toEqual(serverIds);
    expect(screen.getByTestId("queue-count")).toHaveTextContent("0");
    expect(screen.getByTestId("open-invoices")).toHaveTextContent("0");
    expect(within(screen.getByTestId("list")).getAllByText("Synchronisé")).toHaveLength(5);

    const serverTickets: QueueTicketView[] = serverIds.map((id, index) => ({
      id,
      ticket_number: `A-00${index + 1}`,
      status: "waiting",
      issued_at: new Date().toISOString(),
      visit_type: "walk_in",
      notes: null,
      patient: { first_name: "Patient", last_name: `${index + 1}` },
      doctorName: null,
      serviceName: "Consultation générale",
    }));

    reopened.unmount();
    const reloaded = render(<ScenarioView serverTickets={serverTickets} />);
    await waitFor(() => {
      expect(screen.getByTestId("queue-count")).toHaveTextContent("0");
    });
    expect(screen.getByTestId("open-invoices")).toHaveTextContent("0");
    expect(screen.queryByText(/^H-00/)).not.toBeInTheDocument();
    for (const serverTicket of serverTickets) {
      expect(screen.getByText(serverTicket.ticket_number)).toBeInTheDocument();
    }
    // Chaque ticket serveur n'apparaît qu'une fois (aucun doublon local/serveur).
    expect(screen.getAllByText(/^A-00/)).toHaveLength(5);

    await act(async () => {
      await flushOfflineQueue({ force: true });
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);

    reloaded.unmount();
  });
});
