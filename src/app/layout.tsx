import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { CookieConsentBanner } from "@/components/consent/cookie-consent-banner";
import { PwaRegister } from "@/components/pwa/pwa-register";
import { SplashScreen } from "@/components/layout/splash-screen";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: { default: "FACTURE PRO — Devis et factures en 30 secondes", template: "%s · FACTURE PRO" },
  description:
    "Créez des devis et factures professionnels en FCFA et envoyez-les sur WhatsApp. Pour les artisans, commerçants et prestataires du Togo.",
  applicationName: "FACTURE PRO",
  icons: { icon: "/icons/icon-32.png", apple: "/icons/apple-touch-icon.png", shortcut: "/icons/icon-192.png" },
  appleWebApp: { capable: true, title: "FACTURE PRO", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#115f45",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={sans.variable} style={{ ["--font-display" as string]: "var(--font-sans)" }}>
      <body>
        <ToastProvider>
          {children}
          <CookieConsentBanner />
        </ToastProvider>
        <PwaRegister />
        <SplashScreen />
      </body>
    </html>
  );
}
