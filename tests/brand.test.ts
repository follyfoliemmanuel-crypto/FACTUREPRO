import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzePixels,
  buildAllThemes,
  buildPalette,
  checkPaletteContrast,
  contrastRatio,
  deltaEHex,
  hexToOklch,
  pickRoles,
  proposeFromAnalysis,
  variantCount,
  applyProposal,
  setManualColor,
  resetToAuto,
  activePalette,
  styleFor,
  STYLE_IDS,
  parseBrandSettings,
  defaultBrandSettings,
  FALLBACK_ROLES,
  manualWarnings,
  type ColorAnalysis,
} from "../src/lib/brand";
import { TEST_LOGOS, rasterize } from "./fixtures/logos";

const analyses = new Map<string, ColorAnalysis>();
async function analysisOf(id: string) {
  if (!analyses.has(id)) {
    const logo = TEST_LOGOS.find((l) => l.id === id)!;
    analyses.set(id, analyzePixels(await rasterize(logo)));
  }
  return analyses.get(id)!;
}

const hueNear = (hex: string, hue: number, tol = 25) => {
  const h = hexToOklch(hex).h;
  const d = Math.abs(h - hue) % 360;
  return Math.min(d, 360 - d) <= tol;
};

describe("Analyse des logos", () => {
  it("monochrome : détecte un logo sans couleur, fond transparent", async () => {
    const a = await analysisOf("monochrome");
    assert.equal(a.background, "transparent");
    assert.equal(a.isMonochrome, true);
    assert.ok(a.colors[0].L < 0.25, "la couleur principale doit être sombre");
  });

  it("multicolore : retrouve rouge, bleu, jaune, vert sans le fond blanc", async () => {
    const a = await analysisOf("multicolore");
    assert.equal(a.background, "white");
    assert.ok(!a.colors.some((c) => c.L > 0.97 && c.C < 0.02), "le blanc du fond ne doit pas apparaître");
    const targets = ["#d62828", "#1d4ed8", "#f6c90e", "#15803d"];
    for (const t of targets) {
      assert.ok(a.colors.some((c) => deltaEHex(c.hex, t) < 0.05), `couleur ${t} attendue, trouvé ${a.colors.map((c) => c.hex)}`);
    }
    const roles = pickRoles(a);
    assert.ok(deltaEHex(roles.primary, "#d62828") < 0.05 || deltaEHex(roles.primary, "#1d4ed8") < 0.05);
  });

  it("transparent : ignore les pixels transparents, primaire orange", async () => {
    const a = await analysisOf("transparent");
    assert.equal(a.background, "transparent");
    assert.ok(a.transparentRatio > 0.3);
    assert.ok(hueNear(pickRoles(a).primary, hexToOklch("#f97316").h));
  });

  it("fond blanc : le fond ne domine pas, primaire bleu marine", async () => {
    const a = await analysisOf("fond-blanc");
    assert.equal(a.background, "white");
    assert.ok(deltaEHex(a.colors[0].hex, "#1e3a8a") < 0.04, `trouvé ${a.colors[0].hex}`);
    assert.ok(deltaEHex(pickRoles(a).primary, "#1e3a8a") < 0.04);
  });

  it("très clair : garde la teinte mais rend le texte lisible", async () => {
    const a = await analysisOf("tres-clair");
    const roles = pickRoles(a);
    const p = buildPalette(roles);
    assert.ok(contrastRatio(p.primaryText, "#ffffff") >= 4.5);
    assert.ok(Math.abs(hexToOklch(p.primaryText).h - hexToOklch(roles.primary).h) < 20, "teinte conservée");
    // Les aplats (en-tête de tableau, total) ne doivent pas être délavés
    assert.ok(hexToOklch(p.primaryFill).L < 0.7, `aplat trop pâle : ${p.primaryFill}`);
    assert.ok(Math.abs(hexToOklch(p.primaryFill).h - hexToOklch(roles.primary).h) < 20, "teinte de l'aplat conservée");
  });

  it("sombre : détecte le fond uni sombre et retient l'or", async () => {
    const a = await analysisOf("sombre");
    assert.equal(a.background, "solid");
    assert.ok(a.colors.some((c) => deltaEHex(c.hex, "#d4a017") < 0.05), `trouvé ${a.colors.map((c) => c.hex)}`);
    assert.ok(hueNear(pickRoles(a).primary, hexToOklch("#d4a017").h));
  });

  it("détaillé : limite le nombre de couleurs et retient le violet dominant", async () => {
    const a = await analysisOf("detaille");
    assert.ok(a.colors.length <= 6);
    assert.ok(hueNear(pickRoles(a).primary, hexToOklch("#7c3aed").h, 30), `primaire ${pickRoles(a).primary}`);
  });

  it("image entièrement transparente : valeurs de secours", () => {
    const data = new Uint8Array(20 * 20 * 4); // tout à 0 => alpha 0
    const a = analyzePixels({ data, width: 20, height: 20 });
    assert.equal(a.colors.length, 0);
    assert.deepEqual(pickRoles(a), FALLBACK_ROLES);
  });

  it("analyse déterministe (même logo => mêmes couleurs)", async () => {
    const logo = TEST_LOGOS.find((l) => l.id === "detaille")!;
    const px = await rasterize(logo);
    assert.deepEqual(analyzePixels(px), analyzePixels(px));
  });
});

describe("Palettes et contraste", () => {
  for (const logo of TEST_LOGOS) {
    it(`${logo.label} : toutes les paires texte/fond respectent le contraste`, async () => {
      const a = await analysisOf(logo.id);
      for (let v = 0; v < variantCount(a); v++) {
        const p = buildPalette(pickRoles(a, v));
        const failures = checkPaletteContrast(p).filter((c) => !c.ok);
        assert.deepEqual(failures, [], JSON.stringify(failures));
      }
    });
  }

  it("couleurs manuelles extrêmes : le système reste lisible", () => {
    const extremes = ["#ffff00", "#ffffff", "#000000", "#00ff00", "#888888"];
    for (const c of extremes) {
      const p = buildPalette(FALLBACK_ROLES, { primary: c, total: c, accent: c, secondary: c });
      const failures = checkPaletteContrast(p).filter((x) => !x.ok);
      assert.deepEqual(failures, [], `${c}: ${JSON.stringify(failures)}`);
    }
  });

  it("fond personnalisé foncé : texte inversé et avertissement", () => {
    const p = buildPalette(FALLBACK_ROLES, { background: "#111827" });
    assert.ok(contrastRatio(p.text, p.background) >= 7);
    assert.ok(manualWarnings(FALLBACK_ROLES, { background: "#111827" }).length > 0);
  });

  it("les 10 designs utilisent tous la palette du logo", async () => {
    const a = await analysisOf("multicolore");
    const p = buildPalette(pickRoles(a));
    const themes = buildAllThemes(p);
    assert.ok(themes.length >= 10);
    assert.deepEqual(themes.map((t) => t.id), STYLE_IDS);
    for (const t of themes) assert.equal(t.palette, p);
    assert.ok(new Set(themes.map((t) => t.header)).size >= 3);
    assert.ok(new Set(themes.map((t) => t.total.variant)).size >= 3);
  });
});

describe("Préférences de marque", () => {
  it("régénérer propose une primaire différente pour un logo multicolore", async () => {
    const a = await analysisOf("multicolore");
    assert.ok(variantCount(a) >= 3);
    assert.notEqual(proposeFromAnalysis(a, 0).palette.primary, proposeFromAnalysis(a, 1).palette.primary);
  });

  it("appliquer une nouvelle proposition ne supprime pas les couleurs manuelles", async () => {
    let s = setManualColor(defaultBrandSettings(), "primary", "#aa0000");
    s = applyProposal(s, proposeFromAnalysis(await analysisOf("fond-blanc")), "moderne", "both");
    assert.equal(s.mode, "custom");
    assert.equal(s.manual.primary, "#aa0000");
    assert.equal(activePalette(s).primary, "#aa0000");
    s = resetToAuto(s);
    assert.equal(s.mode, "auto");
    assert.ok(deltaEHex(activePalette(s).primary, "#1e3a8a") < 0.04);
  });

  it("designs distincts pour devis et factures", () => {
    const base = defaultBrandSettings();
    const prop = proposeFromAnalysis(null);
    let s = applyProposal(base, prop, "classique", "devis");
    s = applyProposal(s, prop, "elegant", "facture");
    assert.equal(styleFor(s, "devis"), "classique");
    assert.equal(styleFor(s, "facture"), "elegant");
    s = applyProposal(s, prop, "moderne", "both");
    assert.equal(styleFor(s, "facture"), "moderne");
  });

  it("parseBrandSettings rejette les valeurs corrompues", () => {
    const s = parseBrandSettings({ mode: "hack", quoteStyle: "x", manual: { primary: "javascript:" }, autoRoles: { primary: 12 } });
    assert.equal(s.mode, "auto");
    assert.equal(s.quoteStyle, "classique");
    assert.equal(s.manual.primary, undefined);
    assert.equal(s.autoRoles.primary, FALLBACK_ROLES.primary);
  });
});
