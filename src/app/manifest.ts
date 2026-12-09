import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "FACTURE PRO — Devis et factures en FCFA",
    short_name: "FACTURE PRO",
    description:
      "Créez des devis et factures professionnels en FCFA, suivez vos paiements et envoyez vos documents sur WhatsApp.",
    start_url: "/tableau-de-bord",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f9fafb",
    theme_color: "#115f45",
    lang: "fr",
    dir: "ltr",
    categories: ["business", "finance", "productivity"],
    prefer_related_applications: false,
    icons: [
      { src: "/icons/icon-32.png", sizes: "32x32", type: "image/png" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
    shortcuts: [
      {
        name: "Nouveau devis",
        short_name: "Nouveau devis",
        url: "/documents/nouveau?type=devis",
      },
      {
        name: "Nouvelle facture",
        short_name: "Nouvelle facture",
        url: "/documents/nouveau?type=facture",
      },
    ],
  };
}
