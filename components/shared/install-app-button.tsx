"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type InstallWindow = Window & {
  __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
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

function isIosDevice(): boolean {
  const ua = window.navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) {
    return true;
  }
  return /macintosh/i.test(ua) && window.navigator.maxTouchPoints > 1;
}

export function InstallAppButton({ className }: { className?: string }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedByEvent, setInstalledByEvent] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const installed = installedByEvent || (hydrated && isStandalone());
  const isIos = hydrated && isIosDevice();

  useEffect(() => {
    const installWindow = window as InstallWindow;

    function syncPrompt() {
      setPromptEvent(installWindow.__deferredInstallPrompt ?? null);
    }

    function handlePrompt(event: Event) {
      event.preventDefault();
      installWindow.__deferredInstallPrompt = event as BeforeInstallPromptEvent;
      setPromptEvent(event as BeforeInstallPromptEvent);
    }

    function handleInstalled() {
      installWindow.__deferredInstallPrompt = null;
      setInstalledByEvent(true);
      setPromptEvent(null);
      setShowHelp(false);
    }

    if (installWindow.__deferredInstallPrompt) {
      syncPrompt();
    }

    window.addEventListener("installpromptready", syncPrompt);
    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("installpromptready", syncPrompt);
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
      (window as InstallWindow).__deferredInstallPrompt = null;
      setPromptEvent(null);
      return;
    }

    setShowHelp((visible) => !visible);
  }

  if (installed) {
    return null;
  }

  return (
    <div className={cn("relative", className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={install}
        aria-label="Installer l'application"
        aria-expanded={showHelp}
        title="Installer l'application sur votre appareil"
        className="gap-2"
      >
        <Download className="size-4" />
        <span className="hidden sm:inline">Installer</span>
      </Button>
      {showHelp ? (
        <div
          role="dialog"
          aria-label="Installation de l'application"
          className="bg-popover text-popover-foreground absolute right-0 z-30 mt-2 w-72 rounded-lg border p-3 text-xs shadow-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium">Installer l&apos;application</p>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              aria-label="Fermer"
              className="text-muted-foreground hover:text-foreground -mt-1 -mr-1 rounded p-1"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {isIos ? (
            <ol className="text-muted-foreground mt-2 grid list-decimal gap-1 pl-4">
              <li>Ouvrez cette page dans Safari.</li>
              <li>
                Touchez le bouton <span className="text-foreground font-medium">Partager</span>.
              </li>
              <li>
                Choisissez{" "}
                <span className="text-foreground font-medium">Sur l&apos;écran d&apos;accueil</span>.
              </li>
              <li>Validez avec « Ajouter ».</li>
            </ol>
          ) : (
            <ol className="text-muted-foreground mt-2 grid list-decimal gap-1 pl-4">
              <li>
                Ouvrez le menu du navigateur (
                <span className="text-foreground font-medium">⋮</span> ou{" "}
                <span className="text-foreground font-medium">…</span>).
              </li>
              <li>
                Choisissez{" "}
                <span className="text-foreground font-medium">Installer l&apos;application</span>{" "}
                ou <span className="text-foreground font-medium">Ajouter à l&apos;écran d&apos;accueil</span>.
              </li>
            </ol>
          )}
          <p className="text-muted-foreground mt-2 text-[11px]">
            L&apos;application s&apos;ouvre ensuite en plein écran, sans barre d&apos;adresse.
          </p>
        </div>
      ) : null}
    </div>
  );
}
