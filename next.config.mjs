/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // Preuves de paiement jusqu'à 4 Mo envoyées par server action.
    serverActions: { bodySizeLimit: "5mb" },
  },
  // Next.js 16 : Turbopack est le bundler par défaut (dev et build). L'ancienne
  // configuration `webpack` ferait échouer `next build` : elle est remplacée ici.
  // pdfjs-dist référence le module natif "canvas" (usage Node uniquement) ;
  // l'aperçu PDF étant rendu dans le navigateur, on le remplace par un module vide.
  turbopack: {
    resolveAlias: {
      canvas: "./src/lib/empty-module.ts",
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
