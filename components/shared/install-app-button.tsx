"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Info,
  MoreVertical,
  Share,
  ShieldCheck,
  Smartphone,
  SquarePlus,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  getDevicePlatform,
  isIosSafari,
  isStandaloneDisplay,
  STANDALONE_DISPLAY_MODES,
} from "@/lib/pwa/install";
import { cn } from "@/lib/utils";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type InstallWindow = Window & {
  __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
};

type NavigatorWithStandalone = Navigator & { standalone?: boolean };

function subscribe(): () => void {
  return () => undefined;
}

function getStandaloneState(): boolean {
  return isStandaloneDisplay(
    (query) => window.matchMedia(query).matches,
    (window.navigator as NavigatorWithStandalone).standalone === true,
  );
}

function subscribeToDisplayMode(callback: () => void): () => void {
  const queries = STANDALONE_DISPLAY_MODES.map((mode) =>
    window.matchMedia(`(display-mode: ${mode})`),
  );
  queries.forEach((query) => query.addEventListener("change", callback));
  return () => queries.forEach((query) => query.removeEventListener("change", callback));
}

export function InstallAppButton({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const standalone = useSyncExternalStore(subscribeToDisplayMode, getStandaloneState, () => false);
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedByEvent, setInstalledByEvent] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const installed = installedByEvent || (hydrated && standalone);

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

  useEffect(() => {
    if (!showHelp) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShowHelp(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [showHelp]);

  const userAgent = hydrated ? window.navigator.userAgent : "";
  const maxTouchPoints = hydrated ? window.navigator.maxTouchPoints : 0;
  const isIos = hydrated && getDevicePlatform(userAgent, maxTouchPoints) === "ios";
  const isSafariOnIos = hydrated && isIosSafari(userAgent, maxTouchPoints);

  async function install() {
    if (promptEvent) {
      const event = promptEvent;
      (window as InstallWindow).__deferredInstallPrompt = null;
      setPromptEvent(null);
      try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice.outcome === "accepted") {
          setInstalledByEvent(true);
        }
      } catch {
        setShowHelp(true);
      }
      return;
    }

    setShowHelp(true);
  }

  if (installed) {
    return null;
  }

  return (
    <>
      <Button
        type="button"
        variant={compact ? "ghost" : "outline"}
        size={compact ? "icon" : "sm"}
        onClick={install}
        aria-label="Installer l'application"
        aria-haspopup="dialog"
        title="Installer l'application sur votre téléphone ou votre ordinateur"
        className={compact ? className : cn("gap-2", className)}
      >
        <Download className="size-4" aria-hidden="true" />
        {compact ? null : <span>Installer l&apos;application</span>}
      </Button>

      {showHelp ? (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setShowHelp(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-app-title"
            className="bg-background max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-2xl border p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
                  <Smartphone className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="install-app-title" className="text-base font-semibold">
                    Installer l&apos;application
                  </h2>
                  <p className="text-muted-foreground text-xs">
                    Clinique Médicale sur votre écran d&apos;accueil
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                aria-label="Fermer"
                autoFocus
                className="text-muted-foreground hover:text-foreground -mt-1 -mr-1 rounded-lg p-2"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {isIos ? (
              <div className="mt-4 grid gap-3">
                {!isSafariOnIos ? (
                  <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>
                      Sur iPhone et iPad, l&apos;installation se fait depuis{" "}
                      <strong>Safari</strong>. Ouvrez cette adresse dans Safari, puis suivez les
                      étapes ci-dessous.
                    </span>
                  </p>
                ) : null}

                <ol className="grid gap-2.5">
                  <GuideStep
                    number={1}
                    title="Ouvrez la page dans Safari"
                    description="Utilisez le navigateur Safari, pas un navigateur intégré à une autre application."
                  />
                  <GuideStep
                    number={2}
                    title="Touchez le bouton Partager"
                    description="C'est l'icône carré avec une flèche vers le haut, en bas de l'écran."
                    icon={<Share className="size-4" aria-hidden="true" />}
                  />
                  <GuideStep
                    number={3}
                    title="Choisissez « Sur l'écran d'accueil »"
                    description="Faites défiler le menu de partage puis touchez cette option."
                    icon={<SquarePlus className="size-4" aria-hidden="true" />}
                  />
                  <GuideStep
                    number={4}
                    title="Touchez « Ajouter »"
                    description="L'icône Clinique Médicale apparaît sur votre écran d'accueil."
                    icon={<Check className="size-4" aria-hidden="true" />}
                  />
                </ol>

                <div
                  aria-hidden="true"
                  className="bg-muted/50 mt-1 rounded-2xl border p-3"
                >
                  <p className="text-muted-foreground mb-2 text-center text-[11px] font-medium">
                    Barre d&apos;outils Safari
                  </p>
                  <div className="bg-background text-muted-foreground flex items-center justify-around rounded-xl border px-2 py-2">
                    <ChevronLeft className="size-4" />
                    <ChevronRight className="size-4" />
                    <span className="text-primary flex flex-col items-center gap-1 rounded-lg border border-primary bg-primary/10 px-2 py-1">
                      <Share className="size-4" />
                      <span className="text-[10px] font-semibold">Partager</span>
                    </span>
                    <Bookmark className="size-4" />
                    <Copy className="size-4" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid gap-3">
                <ol className="grid gap-2.5">
                  <GuideStep
                    number={1}
                    title="Ouvrez le menu de votre navigateur"
                    description="Touchez l'icône ⋮ ou … en haut à droite de Chrome, Edge ou Samsung Internet."
                    icon={<MoreVertical className="size-4" aria-hidden="true" />}
                  />
                  <GuideStep
                    number={2}
                    title="Choisissez « Installer l'application »"
                    description="Selon le navigateur : « Installer l'application » ou « Ajouter à l'écran d'accueil »."
                    icon={<Download className="size-4" aria-hidden="true" />}
                  />
                  <GuideStep
                    number={3}
                    title="Confirmez l'installation"
                    description="Touchez « Installer » ou « Ajouter ». L'application s'ouvre alors dans sa propre fenêtre."
                    icon={<Check className="size-4" aria-hidden="true" />}
                  />
                </ol>

                <div aria-hidden="true" className="bg-muted/50 mt-1 rounded-2xl border p-3">
                  <p className="text-muted-foreground mb-2 text-center text-[11px] font-medium">
                    Menu du navigateur
                  </p>
                  <div className="bg-background rounded-xl border p-2 text-xs">
                    <div className="text-muted-foreground flex items-center justify-between px-2 pb-2">
                      <span>Clinique Médicale</span>
                      <span className="text-primary flex size-6 items-center justify-center rounded-lg border border-primary bg-primary/10">
                        <MoreVertical className="size-3.5" />
                      </span>
                    </div>
                    <div className="text-primary flex items-center gap-2 rounded-lg border bg-primary/10 px-2 py-1.5 font-medium">
                      <Download className="size-4" />
                      Installer l&apos;application
                    </div>
                  </div>
                </div>

                {hydrated && getDevicePlatform(userAgent, maxTouchPoints) === "other" ? (
                  <p className="text-muted-foreground flex items-start gap-2 rounded-xl border p-3 text-xs">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>
                      Si cette option n&apos;apparaît pas, votre navigateur ne permet pas
                      l&apos;installation directe. Utilisez Chrome ou Edge sur ordinateur, ou
                      Chrome sur Android. Sur iPhone, utilisez Safari.
                    </span>
                  </p>
                ) : (
                  <p className="text-muted-foreground flex items-start gap-2 rounded-xl border p-3 text-xs">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>
                      Si l&apos;option n&apos;apparaît pas, votre navigateur ne propose pas
                      l&apos;installation directe. Essayez avec Chrome ou Samsung Internet.
                    </span>
                  </p>
                )}
              </div>
            )}

            <p className="text-muted-foreground mt-4 flex items-start gap-2 text-[11px] leading-relaxed">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                L&apos;application s&apos;ouvre en plein écran, sans barre d&apos;adresse. Vous
                gardez le même compte, les mêmes identifiants et les mêmes données que sur le
                site web.
              </span>
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}

function GuideStep({
  number,
  title,
  description,
  icon,
}: {
  number: number;
  title: string;
  description: string;
  icon?: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 rounded-xl border p-3">
      <span className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
        {number}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          {title}
          {icon}
        </span>
        <span className="text-muted-foreground mt-0.5 block text-xs leading-relaxed">
          {description}
        </span>
      </span>
    </li>
  );
}
