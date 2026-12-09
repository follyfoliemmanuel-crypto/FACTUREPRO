import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { FIRST_GUIDE_ID, GUIDES } from "../src/components/guide/guides";

const ORIGINAL_IDS = [
  "welcome",
  "notifications",
  "menu",
  "company",
  "personalization",
  "clients",
  "products",
  "devis",
  "facture",
  "share",
  "finances",
  "abonnement",
];

describe("Tutoriel : ciblage précis des 12 étapes", () => {
  const guide = GUIDES.find((item) => item.id === FIRST_GUIDE_ID);

  it("les 12 étapes existantes sont conservées", () => {
    assert.ok(guide);
    assert.deepEqual(
      guide.steps.map((step) => step.id),
      ORIGINAL_IDS,
    );
  });

  it("chaque étape contient une cible principale précise, pas seulement le menu", () => {
    assert.ok(guide);
    for (const step of guide.steps) {
      const phases = step.phases ?? [
        { id: `${step.id}-main`, target: step.target, href: step.href },
      ];
      const targets = phases.flatMap((phase) => [phase.target, ...(phase.targetFallbacks ?? [])]).filter(Boolean);
      assert.ok(targets.length > 0, `${step.id} : aucune cible`);
      assert.ok(targets.every((target) => !String(target).startsWith("nav-") || phases.some((p) => p.target === target && phases.length > 1) || step.id === "menu"), `${step.id}`);
      if (step.id !== "menu") assert.ok(targets.some((target) => !String(target).startsWith("nav-")), `${step.id} : cible menu seule`);
    }
  });

  it("les rubriques navigables ont une phase menu puis une phase contenu/action", () => {
    assert.ok(guide);
    const navigable = ["company", "personalization", "clients", "products", "devis", "facture", "share", "finances", "abonnement"];
    for (const id of navigable) {
      const step = guide.steps.find((item) => item.id === id);
      assert.ok(step, id);
      const phases = step.phases ?? [];
      assert.ok(phases.some((phase) => phase.target?.startsWith("nav-")), `${id} : phase menu`);
      assert.ok(phases.some((phase) => phase.href), `${id} : navigation`);
      assert.ok(phases.some((phase) => phase.target && !phase.target.startsWith("nav-")), `${id} : cible contenu`);
    }
  });

  it("les cibles stables existent dans les composants réels", () => {
    const source = readFileSync("src/components/clients/client-manager.tsx", "utf8") +
      readFileSync("src/components/company/company-form.tsx", "utf8") +
      readFileSync("src/components/documents/document-editor.tsx", "utf8") +
      readFileSync("src/components/documents/line-items-editor.tsx", "utf8") +
      readFileSync("src/components/notifications/notification-center.tsx", "utf8") +
      readFileSync("src/app/(compte)/abonnement/page.tsx", "utf8");
    for (const target of [
      "clients-add",
      "clients-list",
      "company-form",
      "document-form",
      "document-type",
      "document-lines",
      "document-line-fields",
      "document-line-add",
      "document-save-btn",
      "notifications-panel",
      "subscription-status",
      "subscription-payment",
      "subscription-code",
    ]) assert.ok(source.includes(target), target);
  });
});
