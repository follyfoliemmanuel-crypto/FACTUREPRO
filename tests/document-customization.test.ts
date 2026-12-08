import test from "node:test";
import assert from "node:assert/strict";
import { computeTotals, lineTotal, validateDraft } from "../src/lib/documents/calc";
import { DEFAULT_DOCUMENT_CUSTOMIZATION, parseDocumentCustomization } from "../src/lib/documents/customization";
import { UNIT_OPTIONS, unitDisplay } from "../src/lib/documents/units";

test("unités professionnelles + unité libre normalisée", () => {
  const values = UNIT_OPTIONS.map((u) => u.value);
  for (const u of ["u","pc","kg","g","t","L","ml","m3","m","cm","km","m2","ha","carton","paquet","sac","boite","rouleau","h","jour","mois","forfait"]) {
    assert.ok(values.includes(u), `unité ${u}`);
  }
  assert.equal(unitDisplay("m2"), "m²");
  assert.equal(unitDisplay("m3"), "m³");
});

test("quantités décimales + remises ligne + totaux exacts", () => {
  assert.equal(lineTotal({ quantity: 2.5, unitPrice: 4500 }), 11250);
  assert.equal(lineTotal({ quantity: 12.5, unitPrice: 3000 }), 37500);
  assert.equal(lineTotal({ quantity: 3.75, unitPrice: 1000 }), 3750);
  assert.equal(lineTotal({ quantity: 1.5, unitPrice: 1000 }), 1500);
  assert.equal(lineTotal({ quantity: 0.75, unitPrice: 1000 }), 750);
  assert.equal(lineTotal({ quantity: 10, unitPrice: 4500, lineDiscount: 1000 }), 44000);
  assert.equal(lineTotal({ quantity: 2, unitPrice: 4500, lineDiscount: 9000 }), 0);
  const totals = computeTotals([
    { id: "1", description: "Ciment", quantity: 10, unitPrice: 4500, unit: "sac" },
    { id: "2", description: "Carrelage", quantity: 20, unitPrice: 3000, unit: "m2", lineDiscount: 1000 },
  ], 2500);
  assert.equal(totals.subtotal, 104000);
  assert.equal(totals.discount, 2500);
  assert.equal(totals.total, 101500);
});

test("personnalisation documents : défauts + parse + sauvegarde-friendly + colonnes", () => {
  const parsed = parseDocumentCustomization({
    showLogo: false,
    logoSize: 120,
    logoPosition: "right",
    bodyFontSize: 11,
    margins: 48,
    spacing: 24,
    blocks: { reference: true, details: true, discount: true, unit: true, paymentTerms: true },
    customFields: [{ id: "x", label: "Client", value: "Pro" }],
  });
  assert.equal(parsed.showLogo, false);
  assert.equal(parsed.blocks.reference, true);
  assert.equal(parsed.blocks.discount, true);
  assert.equal(parsed.blocks.description, DEFAULT_DOCUMENT_CUSTOMIZATION.blocks.description);
  assert.equal(parsed.margins, 48);
  assert.equal(parsed.customFields[0]?.label, "Client");
  assert.equal(parseDocumentCustomization(null).version, 1);
});

test("validation des remises + unités + longueurs optionnelles", () => {
  const errors = validateDraft({
    type: "facture",
    numero: null,
    date: "2026-12-08",
    client: { name: "Client", phone: "", neighborhood: "" },
    items: [{ id: "1", description: "Produit", reference: "R1", details: "Détails", quantity: 2, unit: "paquet", unitPrice: 1000, lineDiscount: 3000 }],
    discount: 0,
    notes: "",
  });
  assert.equal(errors["items.0.lineDiscount"], "La remise dépasse le montant de la ligne.");
  assert.equal(errors["items.0.reference"], undefined);
  assert.equal(errors["items.0.details"], undefined);
  assert.equal(errors["items.0.unit"], undefined);
});
