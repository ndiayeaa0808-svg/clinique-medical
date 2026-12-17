import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Clinique Médicale",
    short_name: "Clinique",
    description:
      "Application sécurisée de gestion médicale : rendez-vous, dossiers patients, consultations, analyses et facturation.",
    start_url: "/connexion",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait-primary",
    lang: "fr",
    dir: "ltr",
    categories: ["medical", "health", "productivity"],
    background_color: "#ffffff",
    theme_color: "#2563eb",
    prefer_related_applications: false,
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
    shortcuts: [
      {
        name: "Guichet",
        short_name: "Guichet",
        description: "Enregistrer un patient et encaisser",
        url: "/reception/guichet",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Patients",
        short_name: "Patients",
        description: "Rechercher et ouvrir un dossier patient",
        url: "/reception/patients",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Factures",
        short_name: "Factures",
        description: "Consulter et encaisser les factures",
        url: "/reception/factures",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
