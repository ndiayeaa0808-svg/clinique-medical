"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";

import { OfflineIndicator } from "@/components/shared/offline-indicator";
import { ServiceWorkerRegister } from "@/components/shared/service-worker-register";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
      <Toaster richColors closeButton position="top-right" />
      <ServiceWorkerRegister />
      <OfflineIndicator />
    </ThemeProvider>
  );
}
