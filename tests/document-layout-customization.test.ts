import test from "node:test";
import assert from "node:assert/strict";
import { STYLE_IDS, STYLE_META, buildTheme } from "../src/lib/brand/styles";
import { buildPalette } from "../src/lib/brand/palette";
import { parseDocumentCustomization } from "../src/lib/documents/customization";

test("templates professionnels demandés réellement distincts", () => {
  for (const id of ["classique", "moderne", "elegant", "minimaliste", "corporate"] as const) {
    assert.ok(STYLE_IDS.includes(id), id);
    assert.ok(STYLE_META[id].name, id);
  }
  const palette = buildPalette({ primary: "#0b6e4f", secondary: "#1f3a4d", accent: "#e0a030" });
  const minimal = buildTheme("minimaliste", palette);
  const corporate = buildTheme("corporate", palette);
  assert.notDeepEqual(minimal.table, corporate.table);
  assert.notEqual(minimal.header, corporate.header);
  assert.notEqual(minimal.pagePadding, corporate.pagePadding);
});

test("options mise en forme parsées + palette titres/tableau/bordures + positions", () => {
  const c = parseDocumentCustomization({
    companyPosition: "right",
    clientPosition: "right",
    documentInfoPosition: "left",
    totalsPosition: "center",
    itemsTable: "striped",
    titleSize: 24,
    bodyFontSize: 11,
    margins: 48,
    spacing: 22,
    blocks: { reference: true, details: true, discount: true, stamp: true },
  });
  assert.equal(c.companyPosition, "right");
  assert.equal(c.clientPosition, "right");
  assert.equal(c.documentInfoPosition, "left");
  assert.equal(c.totalsPosition, "center");
  assert.equal(c.itemsTable, "striped");
  assert.equal(c.titleSize, 24);
  assert.equal(c.blocks.stamp, true);
  assert.equal(c.blocks.reference, true);
  assert.equal(c.blocks.description, true);
  const palette = buildPalette(
    { primary: "#0b6e4f", secondary: "#1f3a4d", accent: "#e0a030" },
    { title: "#123456", table: "#234567", border: "#345678" },
  );
  assert.equal(palette.primaryText, "#123456");
  assert.equal(palette.tableHeaderBg, "#234567");
  assert.equal(palette.border, "#345678");
});
