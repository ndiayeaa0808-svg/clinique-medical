import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "[NOM_CLINIQUE] — Gestion médicale",
    short_name: "Clinique",
    description:
      "Logiciel interne de gestion médicale réservé au personnel autorisé.",
    start_url: "/connexion",
    scope: "/",
    display: "standalone",
    lang: "fr",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
