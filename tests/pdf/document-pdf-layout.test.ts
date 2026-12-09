import test from "node:test";
import assert from "node:assert/strict";
import * as React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { DocumentPdf } from "../../src/pdf/document-pdf";
import { buildTheme, STYLE_IDS } from "../../src/lib/brand/styles";
import { buildPalette } from "../../src/lib/brand/palette";
import { DEFAULT_DOCUMENT_CUSTOMIZATION } from "../../src/lib/documents/customization";
import { computeTotals } from "../../src/lib/documents/calc";
import type { CompanyInfo, DocumentDraft } from "../../src/lib/documents/types";

const palette = buildPalette({ primary: "#0b6e4f", secondary: "#1f3a4d", accent: "#e0a030" });

const company: CompanyInfo = {
  name: "Entreprise Exemple de Prestations et Services Divers",
  phone: "90123456",
  neighborhood: "Quartier Tres Long Pour Verifier Le Retour A La Ligne Automatique",
  city: "Lome",
  floozNumber: "90123456",
  tmoneyNumber: "90123456",
  slogan: "Slogan Tres Long Pour Verifier Que Le Texte Ne Chevauche Jamais Le Reste De La Page ".repeat(4),
  logoUrl: null,
};

function draftWithItems(count: number): DocumentDraft {
  const items = Array.from({ length: count }, (_, i) => ({
    id: `l${i}`,
    reference: `REF-${String(i + 1).padStart(4, "0")}`,
    description:
      "Prestation detaillee avec une designation volontairement longue pour provoquer un retour a la ligne automatique",
    details: "Details complementaires de la ligne, egalement longs, sans depasser les bornes du document.",
    quantity: i % 3 === 0 ? 1.5 : 2,
    unit: i % 2 === 0 ? "u" : "m2",
    unitPrice: 12500 + i * 250,
    lineDiscount: i % 4 === 0 ? 5 : 0,
  }));
  return {
    type: "facture",
    numero: "FAC-099",
    date: "2026-01-15",
    dueDate: "2026-02-15",
    client: {
      name: "Client Avec Un Nom Tres Long Pour Tester Les Colonnes Et Les Retours A La Ligne",
      phone: "90123456",
      neighborhood: "Adresse longue du client, quartier, ville et indications complementaires",
    },
    items,
    discount: 1000,
    notes:
      "Merci de votre confiance. Ce document contient des notes longues pour verifier la mise en page et eviter tout chevauchement.",
  };
}

test("PDF facture : contenu long et 45 lignes tiennent sur plusieurs pages sans plantage", async () => {
  const draft = draftWithItems(45);
  const totals = computeTotals(draft.items, draft.discount);
  const allColumns = {
    ...DEFAULT_DOCUMENT_CUSTOMIZATION,
    companyPosition: "right" as const,
    clientPosition: "right" as const,
    totalsPosition: "center" as const,
    blocks: {
      ...DEFAULT_DOCUMENT_CUSTOMIZATION.blocks,
      reference: true,
      details: true,
      quantity: true,
      unit: true,
      unitPrice: true,
      discount: true,
      totalColumn: true,
      subtotal: true,
      discounts: true,
      total: true,
      signature: true,
      stamp: true,
    },
  };
  for (const styleId of STYLE_IDS) {
    for (const customization of [DEFAULT_DOCUMENT_CUSTOMIZATION, allColumns]) {
      const buffer = await renderToBuffer(
        React.createElement(DocumentPdf, {
          draft,
          totals,
          company,
          theme: buildTheme(styleId, palette),
          customization,
        }),
      );
      const raw = buffer.toString("latin1");
      assert.ok(raw.startsWith("%PDF"), `${styleId}: PDF invalide`);
      const pages = raw.match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
      assert.ok(pages >= 2, `${styleId}: ${pages} page(s), multipage attendu`);
    }
  }
});
