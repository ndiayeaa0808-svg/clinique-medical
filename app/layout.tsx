import type { Metadata, Viewport } from "next";

import { Providers } from "@/components/providers";
import { publicEnv } from "@/lib/env";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.appUrl),
  applicationName: "Clinique",
  title: {
    default: "[NOM_CLINIQUE] — Gestion médicale",
    template: "%s | [NOM_CLINIQUE]",
  },
  description:
    "Plateforme de gestion médicale : rendez-vous, dossiers patients, consultations et facturation.",
  openGraph: {
    type: "website",
    locale: "fr_SN",
    siteName: "[NOM_CLINIQUE]",
    title: "[NOM_CLINIQUE] — Gestion médicale",
    description:
      "Rendez-vous en ligne, suivi médical et documents sécurisés au sein d'une clinique à Dakar.",
  },
  twitter: {
    card: "summary_large_image",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Clinique",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1120" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
