import type { Metadata, Viewport } from "next";

import { Providers } from "@/components/providers";
import { publicEnv } from "@/lib/env";
import { getClinicSettings } from "@/lib/services/public";

import "./globals.css";

const APPLE_SPLASH_SCREENS = [
  { width: 320, height: 568, ratio: 2 },
  { width: 375, height: 667, ratio: 2 },
  { width: 375, height: 812, ratio: 3 },
  { width: 390, height: 844, ratio: 3 },
  { width: 393, height: 852, ratio: 3 },
  { width: 402, height: 874, ratio: 3 },
  { width: 414, height: 896, ratio: 2 },
  { width: 414, height: 896, ratio: 3 },
  { width: 420, height: 912, ratio: 3 },
  { width: 428, height: 926, ratio: 3 },
  { width: 430, height: 932, ratio: 3 },
  { width: 440, height: 956, ratio: 3 },
  { width: 744, height: 1133, ratio: 2 },
  { width: 768, height: 1024, ratio: 1 },
  { width: 768, height: 1024, ratio: 2 },
  { width: 810, height: 1080, ratio: 2 },
  { width: 820, height: 1180, ratio: 2 },
  { width: 834, height: 1194, ratio: 2 },
  { width: 1024, height: 1366, ratio: 2 },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const clinic = await getClinicSettings();
  const clinicName = clinic.name?.trim() || "Clinique Médicale";

  return {
    metadataBase: new URL(publicEnv.appUrl),
    applicationName: clinicName,
    title: {
      default: `${clinicName} — Gestion médicale`,
      template: `%s | ${clinicName}`,
    },
    description:
      "Plateforme de gestion médicale : rendez-vous, dossiers patients, consultations et facturation.",
    openGraph: {
      type: "website",
      locale: "fr_SN",
      siteName: clinicName,
      title: `${clinicName} — Gestion médicale`,
      description:
        "Rendez-vous en ligne, suivi médical et documents sécurisés au sein d'une clinique à Dakar.",
    },
    twitter: {
      card: "summary_large_image",
    },
    icons: {
      icon: [
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
        { url: "/icon.svg", type: "image/svg+xml" },
      ],
      apple: [
        { url: "/icons/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" },
        { url: "/icons/apple-touch-icon-167.png", sizes: "167x167", type: "image/png" },
        { url: "/icons/apple-touch-icon-152.png", sizes: "152x152", type: "image/png" },
        { url: "/icons/apple-touch-icon-120.png", sizes: "120x120", type: "image/png" },
      ],
    },
    appleWebApp: {
      capable: true,
      title: clinicName,
      statusBarStyle: "default",
      startupImage: APPLE_SPLASH_SCREENS.map(({ width, height, ratio }) => ({
        url: `/icons/splash/splash-${width}x${height}@${ratio}x.png`,
        media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
      })),
    },
    other: {
      "apple-mobile-web-app-capable": "yes",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1120" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__deferredInstallPrompt=e;window.dispatchEvent(new Event("installpromptready"))});window.addEventListener("appinstalled",function(){window.__deferredInstallPrompt=null});',
          }}
        />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
