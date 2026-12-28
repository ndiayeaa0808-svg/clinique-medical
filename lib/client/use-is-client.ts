"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Indique si le composant est exécuté côté client après l'hydratation.
 * Permet de lire sessionStorage sans provoquer de divergence d'hydratation.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
