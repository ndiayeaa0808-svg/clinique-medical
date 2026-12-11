"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function subscribe(): () => void {
  return () => undefined;
}

function isStandalone(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) {
    return true;
  }

  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * Bouton « Installer l'application » : utilise l'invite native sur Android,
 * Chrome et Edge, et affiche les instructions de partage sur iPhone/iPad.
 */
export function InstallAppButton() {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedByEvent, setInstalledByEvent] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);

  const installed = installedByEvent || (hydrated && isStandalone());
  const isIos = hydrated && /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  useEffect(() => {
    function handlePrompt(event: Event) {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    }

    function handleInstalled() {
      setInstalledByEvent(true);
      setPromptEvent(null);
    }

    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function install() {
    if (promptEvent) {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledByEvent(true);
      }
      setPromptEvent(null);
      return;
    }

    setShowIosHint((visible) => !visible);
  }

  if (installed) {
    return null;
  }

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={install}
        aria-label="Installer l'application"
        title="Installer l'application sur votre appareil"
        className="gap-2"
      >
        <Download className="size-4" />
        <span className="hidden sm:inline">Installer</span>
      </Button>
      {showIosHint ? (
        <div
          role="status"
          className="bg-popover text-popover-foreground absolute right-0 z-20 mt-2 w-64 rounded-md border p-3 text-xs shadow-md"
        >
          {isIos ? (
            <>
              <p className="font-medium">Installer sur iPhone ou iPad</p>
              <p className="text-muted-foreground mt-1">
                Touchez « Partager », puis « Sur l&apos;écran d&apos;accueil ».
              </p>
            </>
          ) : (
            <>
              <p className="font-medium">Installer l&apos;application</p>
              <p className="text-muted-foreground mt-1">
                Ouvrez le menu de votre navigateur puis choisissez « Installer
                l&apos;application » ou « Ajouter à l&apos;écran d&apos;accueil ».
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
