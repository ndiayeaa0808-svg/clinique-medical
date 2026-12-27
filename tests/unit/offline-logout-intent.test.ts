import { afterEach, describe, expect, it } from "vitest";

import { consumeOfflineLogoutIntent, markOfflineLogoutIntent } from "@/lib/offline/logout-intent";

describe("intention de déconnexion hors ligne", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("ne consomme rien sans déconnexion volontaire", () => {
    expect(consumeOfflineLogoutIntent()).toBe(false);
  });

  it("marque puis consomme une seule fois la déconnexion volontaire", () => {
    markOfflineLogoutIntent();
    expect(consumeOfflineLogoutIntent()).toBe(true);
    expect(consumeOfflineLogoutIntent()).toBe(false);
  });
});
