export type DevicePlatform = "ios" | "android" | "other";

export const STANDALONE_DISPLAY_MODES = [
  "standalone",
  "fullscreen",
  "minimal-ui",
  "window-controls-overlay",
] as const;

export function getDevicePlatform(userAgent: string, maxTouchPoints = 0): DevicePlatform {
  if (/iphone|ipad|ipod/i.test(userAgent)) {
    return "ios";
  }

  if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) {
    return "ios";
  }

  if (/android/i.test(userAgent)) {
    return "android";
  }

  return "other";
}

export function isIosSafari(userAgent: string, maxTouchPoints = 0): boolean {
  if (getDevicePlatform(userAgent, maxTouchPoints) !== "ios") {
    return false;
  }

  if (/CriOS|FxiOS|EdgiOS|OPiOS|GSA/i.test(userAgent)) {
    return false;
  }

  return /Safari\//i.test(userAgent);
}

export function isStandaloneDisplay(
  matches: (query: string) => boolean,
  navigatorStandalone = false,
): boolean {
  if (navigatorStandalone) {
    return true;
  }

  return STANDALONE_DISPLAY_MODES.some((mode) => matches(`(display-mode: ${mode})`));
}
