"use client";
/**
 * Entreprise + design de l'utilisateur, fournis par le serveur (Neon) au
 * chargement de l'espace de travail. Le design est enregistré automatiquement
 * (anti-rebond) ; les informations de l'entreprise via le bouton « Enregistrer ».
 */
import * as React from "react";
import type { BrandProposal, BrandSettings } from "@/lib/brand";
import { DEFAULT_DOCUMENT_CUSTOMIZATION, type DocumentCustomization } from "@/lib/documents/customization";
import type { CompanyInfo } from "@/lib/documents/types";
import { saveBrandAction } from "@/app/(app)/actions";

interface WorkspaceContextValue {
  company: CompanyInfo;
  brand: BrandSettings;
  /** Propositions issues d'un nouveau logo, pas encore appliquées. */
  pendingProposal: BrandProposal | null;
  documentSettings: DocumentCustomization;
  setDocumentSettings: (settings: DocumentCustomization) => void;
  /** Toujours vrai : les données arrivent avec la page (conservé pour les composants existants). */
  hydrated: true;
  /** Erreur du dernier enregistrement automatique du design. */
  storageError: string | null;
  setCompany: (c: CompanyInfo) => void;
  setBrand: (updater: (b: BrandSettings) => BrandSettings) => void;
  setPendingProposal: (p: BrandProposal | null) => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  children,
  initialCompany,
  initialBrand,
  initialDocumentSettings,
}: {
  children: React.ReactNode;
  initialCompany: CompanyInfo;
  initialBrand: BrandSettings;
  initialDocumentSettings?: DocumentCustomization;
}) {
  const [company, setCompany] = React.useState(initialCompany);
  const [brand, setBrandState] = React.useState(initialBrand);
  const [documentSettings, setDocumentSettingsState] = React.useState<DocumentCustomization>(initialDocumentSettings ?? DEFAULT_DOCUMENT_CUSTOMIZATION);
  const [pendingProposal, setPendingProposal] = React.useState<BrandProposal | null>(null);
  const [storageError, setStorageError] = React.useState<string | null>(null);
  const savedBrand = React.useRef(initialBrand);

  // Enregistrement automatique du design, 600 ms après la dernière modification.
  React.useEffect(() => {
    if (brand === savedBrand.current) return;
    const t = window.setTimeout(async () => {
      try {
        const res = await saveBrandAction(brand);
        if (res.ok) {
          savedBrand.current = brand;
          setStorageError(null);
        } else {
          setStorageError(res.error);
        }
      } catch {
        setStorageError("Design non enregistré (connexion perdue). Il sera renvoyé à la prochaine modification.");
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [brand]);

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      company,
      brand,
      pendingProposal,
      documentSettings,
      hydrated: true,
      storageError,
      setCompany,
      setBrand: (updater) => setBrandState((b) => updater(b)),
      setDocumentSettings: setDocumentSettingsState,
      setPendingProposal,
    }),
    [company, brand, pendingProposal, documentSettings, storageError],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace doit être utilisé dans <WorkspaceProvider>");
  return ctx;
}
