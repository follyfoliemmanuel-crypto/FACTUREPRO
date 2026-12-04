/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // Logos jusqu'à 4 Mo envoyés par action serveur.
    serverActions: { bodySizeLimit: "5mb" },
  },
  // Les types sont vérifiés par `npm run typecheck` (à lancer avant de pousser) ;
  // une erreur de typage ne bloque jamais un déploiement Vercel.
  typescript: { ignoreBuildErrors: true },
  // pg est un module Node : jamais empaqueté côté navigateur ni par Turbopack.
  serverExternalPackages: ["pg"],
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
