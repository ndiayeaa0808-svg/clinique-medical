import { describe, expect, it } from "vitest";

import {
  getDevicePlatform,
  isIosSafari,
  isStandaloneDisplay,
  STANDALONE_DISPLAY_MODES,
} from "@/lib/pwa/install";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1";
const IPAD_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const WINDOWS_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

describe("getDevicePlatform", () => {
  it("détecte un iPhone et un Android", () => {
    expect(getDevicePlatform(IPHONE_SAFARI)).toBe("ios");
    expect(getDevicePlatform(ANDROID_CHROME)).toBe("android");
    expect(getDevicePlatform(WINDOWS_CHROME)).toBe("other");
  });

  it("détecte un iPad récent qui se présente comme un Mac tactile", () => {
    expect(getDevicePlatform(IPAD_SAFARI, 5)).toBe("ios");
    expect(getDevicePlatform(IPAD_SAFARI, 0)).toBe("other");
  });
});

describe("isIosSafari", () => {
  it("reconnaît Safari sur iPhone et iPad", () => {
    expect(isIosSafari(IPHONE_SAFARI)).toBe(true);
    expect(isIosSafari(IPAD_SAFARI, 5)).toBe(true);
  });

  it("ne confond pas Chrome iOS avec Safari", () => {
    expect(isIosSafari(IPHONE_CHROME)).toBe(false);
  });

  it("retourne false sur Android et ordinateur", () => {
    expect(isIosSafari(ANDROID_CHROME)).toBe(false);
    expect(isIosSafari(WINDOWS_CHROME)).toBe(false);
  });
});

describe("isStandaloneDisplay", () => {
  it("reconnaît le mode standalone iOS", () => {
    expect(isStandaloneDisplay(() => false, true)).toBe(true);
  });

  it("vérifie tous les modes d'affichage applicatifs", () => {
    for (const mode of STANDALONE_DISPLAY_MODES) {
      expect(isStandaloneDisplay((query) => query === `(display-mode: ${mode})`)).toBe(true);
    }
    expect(isStandaloneDisplay(() => false)).toBe(false);
  });
});
