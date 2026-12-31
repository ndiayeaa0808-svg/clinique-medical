import { useState } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GuichetRegisterForm } from "@/components/reception/guichet-register-form";
import { LiveCompactQueueList } from "@/components/reception/live-queue-tickets";
import { OfflineTicketDialog } from "@/components/reception/offline-ticket-dialog";
import { QueueTicketForm } from "@/components/reception/queue-ticket-form";
import { OfflineForm } from "@/components/shared/offline-form";
import {
  getOfflineQueueSnapshot,
  refreshOfflineQueueFromStorage,
  removeOfflineQueueEntry,
} from "@/lib/offline/queue";
import type { OfflineTicket } from "@/lib/offline/tickets";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

const TICKETS_KEY = "clinique-medicale:offline-tickets:v1";

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value,
  });
}

describe("ticket provisoire hors ligne", () => {
  beforeEach(() => {
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
    setOnline(false);
    router.push.mockReset();
    router.refresh.mockReset();
  });

  afterEach(() => {
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
    setOnline(true);
  });

  it("propose et imprime un ticket immédiatement après mise en file hors ligne", async () => {
    const user = userEvent.setup();
    const onQueued = vi.fn();
    const buildOfflineTicket = vi.fn((formData: FormData) => ({
      patientName: String(formData.get("firstName") ?? ""),
      services: ["Consultation générale ×2"],
      doctorName: "Dr Fall",
      visitType: "walk_in",
      clinicName: "Clinique du Plateau",
    }));

    render(
      <OfflineForm
        operation="guichet_check_in"
        label="Enregistrement de l'arrivant"
        buildOfflineTicket={buildOfflineTicket}
        onQueued={onQueued}
      >
        <input name="firstName" defaultValue="Awa" />
        <button type="submit">Enregistrer</button>
      </OfflineForm>,
    );

    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    const dialog = await screen.findByRole("dialog", {
      name: /Ticket provisoire H-001/,
    });
    expect(buildOfflineTicket).toHaveBeenCalledTimes(1);
    expect(onQueued).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByText("H-001")).toBeInTheDocument();
    expect(within(dialog).getByText("Awa")).toBeInTheDocument();
    expect(within(dialog).getByText("Consultation générale ×2")).toBeInTheDocument();
    expect(within(dialog).getByText("Dr Fall")).toBeInTheDocument();
    expect(within(dialog).getByText("Clinique du Plateau")).toBeInTheDocument();
    expect(within(dialog).getByText("Sans rendez-vous")).toBeInTheDocument();
    expect(within(dialog).getByText(/Hors ligne · provisoire/)).toBeInTheDocument();

    const queue = getOfflineQueueSnapshot();
    expect(queue).toHaveLength(1);
    expect(queue[0]?.operation).toBe("guichet_check_in");
    const tickets = JSON.parse(window.localStorage.getItem(TICKETS_KEY) ?? "[]") as {
      number: string;
      queueEntryId: string | null;
    }[];
    expect(tickets.map((ticket) => ticket.number)).toEqual(["H-001"]);
    expect(tickets[0]?.queueEntryId).toBe(queue[0]?.id);

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => undefined);
    await user.click(within(dialog).getByRole("button", { name: /Imprimer le ticket/ }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.offlineTicketPrint).toBe("1");

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(document.documentElement.dataset.offlineTicketPrint).toBeUndefined();

    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    const secondDialog = await screen.findByRole("dialog", {
      name: /Ticket provisoire H-002/,
    });
    expect(within(secondDialog).getByText("H-002")).toBeInTheDocument();
    printSpy.mockRestore();
  });

  it("conserve le ticket lorsque le formulaire est remonté pour réinitialisation", async () => {
    const user = userEvent.setup();

    function ResettingHost() {
      const [version, setVersion] = useState(0);
      const [ticket, setTicket] = useState<OfflineTicket | null>(null);
      return (
        <>
          <OfflineForm
            key={version}
            operation="guichet_check_in"
            onQueued={() => setVersion((current) => current + 1)}
            onOfflineTicket={setTicket}
            buildOfflineTicket={(formData) => ({
              patientName: String(formData.get("lastName") ?? ""),
              services: ["Consultation générale"],
            })}
          >
            <input name="lastName" defaultValue="Ndiaye" />
            <button type="submit">Enregistrer</button>
          </OfflineForm>
          {ticket ? <OfflineTicketDialog ticket={ticket} onClose={() => setTicket(null)} /> : null}
        </>
      );
    }

    render(<ResettingHost />);
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    const dialog = await screen.findByRole("dialog", {
      name: /Ticket provisoire H-001/,
    });
    expect(within(dialog).getByText("Ndiaye")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Ndiaye");

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("propose le ticket provisoire depuis l'enregistrement d'un arrivant", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <GuichetRegisterForm
        clinicName="Clinique du Plateau"
        services={[
          {
            id: "service-1",
            name: "Consultation générale",
            price_xof: 10_000,
            doctors: [{ id: "doctor-1", name: "Dr Fall" }],
          },
        ]}
      />,
    );

    await user.type(screen.getByLabelText("Prénom *"), "Awa");
    await user.type(screen.getByLabelText("Nom *"), "Diop");
    const serviceSelect = container.querySelector('select[name="serviceId"]');
    expect(serviceSelect).not.toBeNull();
    await user.selectOptions(serviceSelect as HTMLSelectElement, "service-1");
    await user.click(screen.getByRole("button", { name: /Enregistrer et encaisser/ }));

    const dialog = await screen.findByRole("dialog", {
      name: /Ticket provisoire H-001/,
    });
    expect(within(dialog).getByText("H-001")).toBeInTheDocument();
    expect(within(dialog).getByText("Awa Diop")).toBeInTheDocument();
    expect(within(dialog).getByText("Consultation générale")).toBeInTheDocument();
    expect(within(dialog).getByText("Dr Fall")).toBeInTheDocument();
    expect(within(dialog).getByText("Clinique du Plateau")).toBeInTheDocument();
    expect(within(dialog).getByText("Sans rendez-vous")).toBeInTheDocument();

    expect(screen.getByLabelText("Prénom *")).toHaveValue("");
    expect(screen.getByLabelText("Nom *")).toHaveValue("");
    expect(getOfflineQueueSnapshot().map((entry) => entry.operation)).toEqual(["guichet_check_in"]);

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => undefined);
    await user.click(within(dialog).getByRole("button", { name: "Suivant : reçu de paiement" }));

    const receiptDialog = await screen.findByRole("dialog", {
      name: /Reçu provisoire R-001/,
    });
    expect(within(receiptDialog).getByText("R-001")).toBeInTheDocument();
    expect(within(receiptDialog).getByText("Awa Diop")).toBeInTheDocument();
    expect(within(receiptDialog).getByText("Consultation générale")).toBeInTheDocument();
    expect(within(receiptDialog).getAllByText(/10\s*000 FCFA/).length).toBeGreaterThan(0);

    await user.click(within(receiptDialog).getByRole("button", { name: /Imprimer le reçu/ }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.offlineReceiptPrint).toBe("1");

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(document.documentElement.dataset.offlineReceiptPrint).toBeUndefined();
    printSpy.mockRestore();

    await user.click(screen.getByRole("button", { name: "Reçu R-001" }));
    const reprintDialog = await screen.findByRole("dialog", {
      name: /Reçu provisoire R-001/,
    });
    expect(within(reprintDialog).getByText("Awa Diop")).toBeInTheDocument();
  });

  it("refuse un email invalide avant de mettre l'enregistrement hors ligne en file", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <GuichetRegisterForm
        clinicName="Clinique du Plateau"
        services={[
          {
            id: "service-1",
            name: "Consultation générale",
            price_xof: 10_000,
            doctors: [{ id: "doctor-1", name: "Dr Fall" }],
          },
        ]}
      />,
    );

    await user.type(screen.getByLabelText("Prénom *"), "Awa");
    await user.type(screen.getByLabelText("Nom *"), "Diop");
    await user.type(screen.getByLabelText("Email"), "emailexemple.com");
    const serviceSelect = container.querySelector('select[name="serviceId"]');
    expect(serviceSelect).not.toBeNull();
    await user.selectOptions(serviceSelect as HTMLSelectElement, "service-1");
    await user.click(screen.getByRole("button", { name: /Enregistrer et encaisser/ }));

    expect(getOfflineQueueSnapshot()).toHaveLength(0);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith(
      "Enregistrement de l'arrivant impossible",
      expect.objectContaining({ description: expect.stringMatching(/Email invalide/i) }),
    );
  });

  it("propose le ticket provisoire depuis le formulaire de ticket d'accueil", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <QueueTicketForm
        patientId="patient-1"
        patientName="Moussa Ndiaye"
        clinicName="Clinique du Plateau"
        redirectTo="/reception/guichet/patient-1"
        doctors={[{ id: "doctor-1", name: "Dr Fall" }]}
        services={[{ id: "service-1", name: "Échographie", price_xof: 15_000 }]}
      />,
    );

    await user.selectOptions(screen.getByLabelText("Type de visite"), "with_appointment");
    await user.selectOptions(screen.getByLabelText("Praticien"), "doctor-1");
    const serviceSelect = container.querySelector('select[name="serviceId"]');
    expect(serviceSelect).not.toBeNull();
    await user.selectOptions(serviceSelect as HTMLSelectElement, "service-1");
    await user.type(screen.getByLabelText("Notes (optionnel)"), "Contrôle hors ligne");
    await user.click(screen.getByRole("button", { name: /Générer le ticket/ }));

    const dialog = await screen.findByRole("dialog", {
      name: /Ticket provisoire H-001/,
    });
    expect(within(dialog).getByText("Moussa Ndiaye")).toBeInTheDocument();
    expect(within(dialog).getByText("Échographie")).toBeInTheDocument();
    expect(within(dialog).getByText("Dr Fall")).toBeInTheDocument();
    expect(within(dialog).getByText("Avec rendez-vous")).toBeInTheDocument();
    expect(within(dialog).getByText("Contrôle hors ligne")).toBeInTheDocument();

    const queue = getOfflineQueueSnapshot();
    expect(queue.map((entry) => entry.operation)).toEqual(["issue_queue_ticket"]);
    expect(queue[0]?.entries).toEqual(
      expect.arrayContaining([
        ["patientId", "patient-1"],
        ["visitType", "with_appointment"],
        ["doctorId", "doctor-1"],
        ["serviceId", "service-1"],
        ["notes", "Contrôle hors ligne"],
      ]),
    );
  });

  it("ne génère pas de ticket lorsque le brouillon est absent", async () => {
    const user = userEvent.setup();
    render(
      <OfflineForm operation="create_patient" buildOfflineTicket={() => null}>
        <button type="submit">Enregistrer</button>
      </OfflineForm>,
    );

    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(getOfflineQueueSnapshot()).toHaveLength(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("affiche le ticket provisoire dans la file tant que l'action reste en attente", async () => {
    const user = userEvent.setup();
    render(
      <>
        <OfflineForm
          operation="guichet_check_in"
          label="Enregistrement de l'arrivant"
          buildOfflineTicket={() => ({
            patientName: "Awa Diop",
            services: ["Consultation générale"],
            doctorName: "Dr Fall",
          })}
        >
          <button type="submit">Enregistrer</button>
        </OfflineForm>
        <LiveCompactQueueList
          tickets={[]}
          secondaryField="service"
          emptyVariant="text"
          emptyTitle="Aucun patient en attente."
        />
      </>,
    );

    expect(screen.getByText("Aucun patient en attente.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await screen.findByRole("dialog", { name: /Ticket provisoire H-001/ });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    expect(screen.getByText("H-001")).toBeInTheDocument();
    expect(screen.getByText("Awa Diop")).toBeInTheDocument();
    expect(screen.getByText("Hors ligne")).toBeInTheDocument();

    const entry = getOfflineQueueSnapshot()[0];
    expect(entry).toBeDefined();
    act(() => {
      removeOfflineQueueEntry(entry.id);
    });

    await waitFor(() => {
      expect(screen.queryByText("H-001")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Aucun patient en attente.")).toBeInTheDocument();
  });
});
