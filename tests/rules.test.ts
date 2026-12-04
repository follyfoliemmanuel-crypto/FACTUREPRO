import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeCompany, validateCompany } from "../src/lib/company";
import { validateClient } from "../src/lib/data/clients";
import { STATUSES_BY_TYPE } from "../src/lib/documents/status";
import { formatDate } from "../src/lib/dates";

describe("Règles métier partagées navigateur / serveur", () => {
  it("entreprise : nom et téléphone obligatoires, numéros togolais", () => {
    const c = sanitizeCompany({ name: "  Couture Ama  ", phone: "+228 90 12 34 56", tmoneyNumber: "70 00 00 00", city: "" });
    assert.deepEqual(validateCompany(c), {});
    assert.equal(c.name, "Couture Ama");
    assert.equal(c.phone, "90123456");
    assert.equal(c.city, "Lomé");
    const e = validateCompany(sanitizeCompany({ name: "", phone: "+33 6 12 34 56 78", slogan: "x".repeat(200) }));
    assert.ok(e.name && e.phone && e.slogan);
    assert.ok(validateCompany(sanitizeCompany({ name: "x".repeat(130), phone: "90000000" })).name);
  });

  it("client : nom obligatoire, téléphone facultatif mais valide", () => {
    assert.deepEqual(validateClient({ name: "Kofi", phone: "" }).errors, {});
    assert.equal(validateClient({ name: "Kofi", phone: "228 99 88 77 66" }).value.phone, "99887766");
    assert.ok(validateClient({ name: " ", phone: "" }).errors.name);
    assert.ok(validateClient({ name: "Kofi", phone: "1234" }).errors.phone);
  });

  it("statuts : un devis n'est jamais « payé », une facture jamais « acceptée »", () => {
    assert.ok(!STATUSES_BY_TYPE.devis.includes("paye"));
    assert.ok(!STATUSES_BY_TYPE.facture.includes("accepte"));
  });

  it("dates à l'heure de Lomé (UTC+0)", () => {
    assert.equal(formatDate("2026-12-04"), "4 déc. 2026");
    assert.equal(formatDate(new Date("2026-12-04T23:30:00Z"), true), "4 déc. 2026 à 23h30");
    assert.equal(formatDate(null), "—");
  });
});
