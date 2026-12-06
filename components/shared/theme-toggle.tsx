"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";

const subscribe = () => () => {};

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  // `false` au rendu serveur et pendant l'hydratation, `true` ensuite : évite
  // toute divergence serveur/client sans setState dans un effet.
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  // Le thème résolu n'est connu que côté client : tant que le composant n'est
  // pas monté, on garde un libellé neutre identique au rendu serveur pour
  // éviter toute erreur d'hydratation.
  const isDark = mounted && resolvedTheme === "dark";
  const label = mounted
    ? isDark
      ? "Activer le thème clair"
      : "Activer le thème sombre"
    : "Changer de thème";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      <Sun className="hidden size-5 dark:block" />
      <Moon className="size-5 dark:hidden" />
    </Button>
  );
}
