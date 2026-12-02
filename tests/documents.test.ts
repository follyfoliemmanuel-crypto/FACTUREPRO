import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeTotals, formatNumero, lineTotal, validateDraft } from "../src/lib/documents/calc";
import type { DocumentDraft } from "../src/lib/documents/types";
import { formatDateLong, formatFCFA, formatQuantity, parseAmountInput, parseQuantityInput } from "../src/lib/format";
import { normalizeTogoPhone } from "../src/lib/phone";
import { buildWhatsAppLink, buildWhatsAppMessage } from "../src/lib/whatsapp";

const NB = " ";
const draft = (over: Partial<DocumentDraft> = {}): DocumentDraft => ({
  type: "facture",
  numero: null,
  date: "2026-12-02",
  client: { name: "Kossi Mensah", phone: "90123456", neighborhood: "Bè" },
  items: [
    { id: "a", description: "Pose prise électrique", quantity: 3, unitPrice: 2500 },
    { id: "b", description: "Câble 2,5 mm² (m)", quantity: 12.5, unitPrice: 450 },
  ],
  discount: 1000,
  notes: "",
  ...over,
});

describe("Calculs", () => {
  it("totaux exacts en FCFA entiers", () => {
    const t = computeTotals(draft().items, 1000);
    assert.equal(lineTotal({ quantity: 12.5, unitPrice: 450 }), 5625);
    assert.equal(t.subtotal, 7500 + 5625);
    assert.equal(t.total, 13125 - 1000);
  });
  it("pas d'erreur flottante (0,1 × 3)", () => {
    assert.equal(lineTotal({ quantity: 0.1, unitPrice: 3 }), 0);
    assert.equal(lineTotal({ quantity: 1.15, unitPrice: 100 }), 115);
  });
  it("la remise est plafonnée au sous-total et jamais négative", () => {
    assert.equal(computeTotals(draft().items, 999999).total, 0);
    assert.equal(computeTotals(draft().items, -50).total, 13125);
  });
  it("validation : client, lignes, remise", () => {
    assert.deepEqual(validateDraft(draft()), {});
    const e = validateDraft(draft({ client: { name: " ", phone: "", neighborhood: "" }, discount: 99999999 }));
    assert.ok(e["client.name"]);
    assert.ok(e.discount);
    assert.ok(validateDraft(draft({ items: [] })).items);
    assert.ok(validateDraft(draft({ items: [{ id: "x", description: "", quantity: 1, unitPrice: 10 }] }))["items.0.description"]);
    assert.ok(validateDraft(draft({ items: [{ id: "x", description: "A", quantity: 1, unitPrice: 10.5 }] }))["items.0.unitPrice"]);
  });
  it("numéros DEV-001 / FAC-001", () => {
    assert.equal(formatNumero("devis", 1), "DEV-001");
    assert.equal(formatNumero("facture", 1234), "FAC-1234");
  });
});

describe("Formats", () => {
  it("FCFA avec espaces insécables", () => {
    assert.equal(formatFCFA(1250000), `1${NB}250${NB}000${NB}FCFA`);
    assert.equal(formatFCFA(0), `0${NB}FCFA`);
  });
  it("quantités et saisies", () => {
    assert.equal(formatQuantity(12.5), "12,5");
    assert.equal(parseAmountInput("15 000"), 15000);
    assert.ok(Number.isNaN(parseAmountInput("15,5")));
    assert.equal(parseQuantityInput("2,5"), 2.5);
    assert.ok(Number.isNaN(parseQuantityInput("2,555")));
  });
  it("dates en français", () => {
    assert.equal(formatDateLong("2026-12-02"), "2 décembre 2026");
    assert.equal(formatDateLong("2026-08-01"), "1er août 2026");
  });
});

describe("Téléphones togolais", () => {
  const valid = ["90 12 34 56", "90123456", "+228 90 12 34 56", "0022890123456", "22890123456", "+228-90.12.34.56"];
  for (const v of valid) {
    it(`accepte « ${v} »`, () => {
      const r = normalizeTogoPhone(v);
      assert.ok(r.ok);
      if (r.ok) {
        assert.equal(r.international, "22890123456");
        assert.equal(r.display, "+228 90 12 34 56");
      }
    });
  }
  for (const v of ["", "9012345", "901234567", "+225 07 12 34 56 78", "abc", "90 12 34 5x"]) {
    it(`refuse « ${v} »`, () => assert.equal(normalizeTogoPhone(v).ok, false));
  }
});

describe("WhatsApp", () => {
  it("message complet et lien wa.me normalisé", () => {
    const msg = buildWhatsAppMessage({ companyName: "Élec Pro", clientName: "Kossi", type: "facture", numero: "FAC-007", total: 12125 });
    assert.match(msg, /Bonjour Kossi/);
    assert.match(msg, /facture n° FAC-007/);
    assert.match(msg, /Élec Pro/);
    assert.match(msg, /12 125 FCFA/);
    const link = buildWhatsAppLink("90 12 34 56", msg);
    assert.ok(link.ok);
    if (link.ok) {
      assert.ok(link.url.startsWith("https://wa.me/22890123456?text="));
      assert.equal(decodeURIComponent(link.url.split("text=")[1]), msg);
    }
  });
  it("sans numéro : ouvre WhatsApp sans destinataire", () => {
    const link = buildWhatsAppLink("", "x");
    assert.ok(link.ok && link.url === "https://wa.me/?text=x");
  });
  it("numéro invalide : erreur explicite", () => {
    const link = buildWhatsAppLink("123", "x");
    assert.equal(link.ok, false);
  });
});

import { amountInWordsFCFA, numberToFrenchWords } from "../src/lib/amount-in-words";

describe("Montant en lettres", () => {
  const cases: [number, string][] = [
    [0, "zéro"],
    [1, "un"],
    [21, "vingt et un"],
    [71, "soixante et onze"],
    [80, "quatre-vingts"],
    [81, "quatre-vingt-un"],
    [91, "quatre-vingt-onze"],
    [100, "cent"],
    [200, "deux cents"],
    [250, "deux cent cinquante"],
    [1000, "mille"],
    [2000, "deux mille"],
    [80000, "quatre-vingt mille"],
    [200000, "deux cent mille"],
    [125000, "cent vingt-cinq mille"],
    [1000000, "un million"],
    [2500000, "deux millions cinq cent mille"],
    [999999, "neuf cent quatre-vingt-dix-neuf mille neuf cent quatre-vingt-dix-neuf"],
  ];
  for (const [n, w] of cases) it(`${n} → ${w}`, () => assert.equal(numberToFrenchWords(n), w));
  it("francs CFA et « de » après million", () => {
    assert.equal(amountInWordsFCFA(12125), "douze mille cent vingt-cinq francs CFA");
    assert.equal(amountInWordsFCFA(3000000), "trois millions de francs CFA");
  });
});
