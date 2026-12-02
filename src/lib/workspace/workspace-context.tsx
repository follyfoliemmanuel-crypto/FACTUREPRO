"use client";
/**
 * État de l'espace de travail pour les phases 1-2 (AVANT Supabase).
 *
 * Les informations de l'entreprise et les préférences de design sont conservées
 * comme BROUILLON LOCAL sur l'appareil (localStorage), clairement signalé dans
 * l'interface. Ce n'est pas une base de données : en phase 3, ce module sera
 * remplacé par la lecture/écriture de la table `profiles` (brand_settings) et
 * de Supabase Storage pour le logo. L'interface publique (hook) restera la même.
 */
import * as React from "react";
import { defaultBrandSettings, parseBrandSettings, type BrandProposal, type BrandSettings } from "@/lib/brand";
import type { CompanyInfo } from "@/lib/documents/types";
import { isTrustedLogoUrl } from "@/lib/cloudinary/rules";

const STORAGE_KEY = "facturepro:brouillon-local:v1";

export const EMPTY_COMPANY: CompanyInfo = {
  name: "",
  phone: "",
  neighborhood: "",
  city: "Lomé",
  floozNumber: "",
  tmoneyNumber: "",
  slogan: "",
  logoUrl: null,
};

interface WorkspaceState {
  company: CompanyInfo;
  brand: BrandSettings;
  /** Propositions issues d'un nouveau logo, pas encore appliquées. */
  pendingProposal: BrandProposal | null;
}

interface WorkspaceContextValue extends WorkspaceState {
  hydrated: boolean;
  storageError: string | null;
  setCompany: (c: CompanyInfo) => void;
  setBrand: (updater: (b: BrandSettings) => BrandSettings) => void;
  setPendingProposal: (p: BrandProposal | null) => void;
  clearLocalDraft: () => void;
}

function withServerLogo(c: CompanyInfo, logo: ServerLogo | null | undefined): CompanyInfo {
  if (logo === undefined) return c;
  return { ...c, logoUrl: logo?.pdfUrl ?? null, logoThumbUrl: logo?.displayUrl ?? null };
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

function sanitizeCompany(raw: unknown): CompanyInfo {
  if (!raw || typeof raw !== "object") return EMPTY_COMPANY;
  const r = raw as Record<string, unknown>;
  const str = (k: keyof CompanyInfo, max = 160) => (typeof r[k] === "string" ? (r[k] as string).slice(0, max) : "");
  // Seules des URL Cloudinary sont acceptées (les anciens logos « data: » locaux sont ignorés).
  const logo = isTrustedLogoUrl(r.logoUrl) ? r.logoUrl : null;
  const thumb = isTrustedLogoUrl(r.logoThumbUrl) ? r.logoThumbUrl : null;
  return {
    name: str("name", 120),
    phone: str("phone", 30),
    neighborhood: str("neighborhood", 120),
    city: str("city", 80) || "Lomé",
    floozNumber: str("floozNumber", 30),
    tmoneyNumber: str("tmoneyNumber", 30),
    slogan: str("slogan", 140),
    logoUrl: logo,
    logoThumbUrl: thumb,
  };
}

/** Logo enregistré côté serveur (Neon + Cloudinary) : il fait foi sur le brouillon local. */
export interface ServerLogo {
  pdfUrl: string;
  displayUrl: string;
}

export function WorkspaceProvider({
  children,
  serverLogo,
}: {
  children: React.ReactNode;
  serverLogo?: ServerLogo | null;
}) {
  const [state, setState] = React.useState<WorkspaceState>({
    company: EMPTY_COMPANY,
    brand: defaultBrandSettings(),
    pendingProposal: null,
  });
  const [hydrated, setHydrated] = React.useState(false);
  const [storageError, setStorageError] = React.useState<string | null>(null);

  // Synchronisation légitime avec un système externe (localStorage), une seule
  // fois après l'hydratation : lire le stockage pendant le rendu casserait le SSR.
  /* eslint-disable react-hooks/set-state-in-effect */
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const company = sanitizeCompany(parsed.company);
        setState({
          company: withServerLogo(company, serverLogo),
          brand: parseBrandSettings(parsed.brand),
          pendingProposal: null,
        });
      } else {
        setState((s) => ({ ...s, company: withServerLogo(s.company, serverLogo) }));
      }
    } catch {
      setStorageError("Le brouillon local n'a pas pu être relu.");
    }
    setHydrated(true);
    // Lecture unique au montage : les changements ultérieurs du logo passent par setCompany.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  React.useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ company: state.company, brand: state.brand }));
        setStorageError(null);
      } catch {
        setStorageError("Espace de stockage de l'appareil insuffisant : le brouillon local n'est pas conservé.");
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [state.company, state.brand, hydrated]);

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      hydrated,
      storageError,
      setCompany: (company) => setState((s) => ({ ...s, company })),
      setBrand: (updater) => setState((s) => ({ ...s, brand: updater(s.brand) })),
      setPendingProposal: (pendingProposal) => setState((s) => ({ ...s, pendingProposal })),
      clearLocalDraft: () => {
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          /* rien */
        }
        setState({ company: EMPTY_COMPANY, brand: defaultBrandSettings(), pendingProposal: null });
      },
    }),
    [state, hydrated, storageError],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace doit être utilisé dans <WorkspaceProvider>");
  return ctx;
}
