/**
 * Rapport visuel du moteur Smart Brand Design sur les 7 logos de test.
 * Usage : npx tsx tests/brand-report.ts  → tests/output/brand-report.html
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyzePixels, buildPalette, checkPaletteContrast, pickRoles, variantCount } from "../src/lib/brand";
import { TEST_LOGOS, rasterize, toPng } from "./fixtures/logos";

const ROWS = [
  ["primary", "Primaire"], ["secondary", "Secondaire"], ["accent", "Accent"],
  ["tableHeaderBg", "En-tête tableau"], ["boxBg", "Encadrés"], ["totalBg", "Total"],
  ["text", "Texte"], ["textMuted", "Texte 2"], ["border", "Bordures"],
] as const;

(async () => {
  const sections: string[] = [];
  for (const logo of TEST_LOGOS) {
    const a = analyzePixels(await rasterize(logo));
    const p = buildPalette(pickRoles(a));
    const checks = checkPaletteContrast(p);
    const ok = checks.filter((c) => c.ok).length;
    const png = (await toPng(logo)).toString("base64");
    sections.push(`
<section>
  <div class="logo"><img src="data:image/png;base64,${png}" alt=""></div>
  <div class="body">
    <h2>${logo.label}</h2>
    <p class="meta">Fond : <b>${a.background}</b> · ${a.isMonochrome ? "monochrome" : "couleurs"} · variantes : ${variantCount(a)} · lisibilité <b>${ok}/${checks.length}</b></p>
    <div class="bar">${a.colors.map((c) => `<span style="background:${c.hex};flex-grow:${Math.max(c.share, 0.04)}" title="${c.hex}"></span>`).join("")}</div>
    <p class="meta">Détectées : ${a.colors.map((c) => `${c.hex} (${Math.round(c.share * 100)} %)`).join(", ")}</p>
    <div class="pal">${ROWS.map(([k, l]) => `<div><i style="background:${p[k]}"></i><small>${l}<br><code>${p[k]}</code></small></div>`).join("")}</div>
    <div class="demo">
      <div class="th" style="background:${p.tableHeaderBg};color:${p.tableHeaderText}">DÉSIGNATION · QTÉ · TOTAL</div>
      <div class="title" style="color:${p.primaryText}">FACTURE</div>
      <div class="box" style="background:${p.boxBg};border-color:${p.boxBorder};color:${p.text}">Client · <span style="color:${p.textMuted}">texte secondaire</span></div>
      <div class="tot" style="background:${p.totalBg};color:${p.totalText}">TOTAL 125 000 FCFA</div>
    </div>
  </div>
</section>`);
  }
  const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Smart Brand Design — rapport de test</title>
<style>
body{font-family:system-ui,sans-serif;margin:24px;background:#f6f4ef;color:#1b2a30}
h1{font-size:22px} section{display:flex;gap:18px;background:#fff;border-radius:12px;padding:16px;margin:12px 0;border:1px solid #e5e1d8}
.logo{width:180px;flex-shrink:0;background:repeating-conic-gradient(#eee 0% 25%,#fff 0% 50%) 0/14px 14px;border-radius:8px;display:flex;align-items:center;justify-content:center}
.logo img{max-width:170px} .body{flex:1} h2{margin:0;font-size:16px} .meta{font-size:12px;color:#556;margin:4px 0}
.bar{display:flex;height:16px;border-radius:4px;overflow:hidden;border:1px solid #ddd;margin:6px 0}
.pal{display:grid;grid-template-columns:repeat(9,1fr);gap:6px;margin:8px 0}.pal i{display:block;height:26px;border-radius:4px;border:1px solid #0001}.pal small{font-size:10px}
.demo{display:grid;grid-template-columns:2fr 1fr 2fr 1.5fr;gap:8px;align-items:center;font-size:11px;font-weight:700}
.th,.tot,.box{padding:7px 9px;border-radius:4px}.box{border:1px solid;font-weight:400}.title{font-size:18px;letter-spacing:2px}
</style><h1>Smart Brand Design — 7 logos de test</h1>${sections.join("")}</html>`;
  const out = join(__dirname, "output");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "brand-report.html"), html);
  console.log("Rapport écrit :", join(out, "brand-report.html"));
})();
