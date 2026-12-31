import { act, render, screen, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OfflineIndicator } from "@/components/shared/offline-indicator";
import { setServerReachable } from "@/lib/offline/connectivity";
import { refreshOfflineQueueFromStorage } from "@/lib/offline/queue";

vi.mock("next/offline", () => ({ useOffline: () => false }));

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value,
  });
}

describe("bannière hors ligne persistante", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    refreshOfflineQueueFromStorage();
    setOnline(false);
    setServerReachable(false);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    setOnline(true);
    setServerReachable(true);
  });

  it("reste visible après plusieurs secondes hors connexion", () => {
    render(<OfflineIndicator />);

    const banner = screen.getByRole("status");
    expect(banner).toHaveTextContent(/Vous êtes hors ligne/i);
    expect(banner.className).not.toContain("notice-auto-dismiss");

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(screen.getByRole("status")).toBe(banner);
    expect(banner).toBeVisible();
    expect(banner).toHaveTextContent(/Vous êtes hors ligne/i);
  });
});
