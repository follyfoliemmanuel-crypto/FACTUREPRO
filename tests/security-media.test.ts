import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkUpload, isSafeUserId, KIND_RULES, sniffFormat } from "../src/lib/storage/rules";
import { TEST_LOGOS, toPng } from "./fixtures/logos";
import sharp from "sharp";

describe("Validation des fichiers B2 (contenu réel)", () => {
  it("PNG, JPEG et WebP réels acceptés pour un logo", async () => {
    const png = await toPng(TEST_LOGOS[1]);
    const jpg = await sharp(png).jpeg().toBuffer();
    const webp = await sharp(png).webp().toBuffer();
    assert.deepEqual(checkUpload("logo", "logo.png", "image/png", png), { ok: true, format: "png", mime: "image/png" });
    assert.equal(checkUpload("logo", "logo.jpeg", "image/jpeg", jpg).ok, true);
    assert.equal(checkUpload("logo", "logo.JPG", "image/jpeg", jpg).ok, true);
    assert.equal(checkUpload("logo", "logo.webp", "image/webp", webp).ok, true);
  });

  it("refus : faux PNG, extension trompeuse, type incohérent", async () => {
    const png = await toPng(TEST_LOGOS[0]);
    const fake = new TextEncoder().encode("<?php system($_GET['x']); ?>");
    assert.equal(checkUpload("logo", "logo.png", "image/png", fake).ok, false);
    assert.equal(checkUpload("logo", "logo.jpg", "image/jpeg", png).ok, false);
    assert.equal(checkUpload("logo", "logo.png", "image/jpeg", png).ok, false);
    assert.equal(checkUpload("logo", "logo", "image/png", png).ok, false);
  });

  it("refus : fichier vide ou trop lourd", () => {
    assert.equal(checkUpload("logo", "logo.png", "image/png", new Uint8Array()).ok, false);
    const big = new Uint8Array(KIND_RULES.logo.maxBytes + 1);
    big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(checkUpload("logo", "logo.png", "image/png", big).ok, false);
  });

  it("justificatifs : PDF accepté uniquement pour les preuves et reçus", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF");
    assert.equal(sniffFormat(pdf), "pdf");
    assert.equal(checkUpload("payment_proof", "preuve.pdf", "application/pdf", pdf).ok, true);
    assert.equal(checkUpload("expense_receipt", "recu.pdf", "application/pdf", pdf).ok, true);
    assert.equal(checkUpload("logo", "logo.pdf", "application/pdf", pdf).ok, false);
  });

  it("identifiants de dossier : pas de traversée de chemin", () => {
    assert.equal(isSafeUserId("abc123_-XYZ"), true);
    assert.equal(isSafeUserId("../autre"), false);
    assert.equal(isSafeUserId("a/b"), false);
    assert.equal(isSafeUserId(""), false);
    assert.equal(isSafeUserId("x".repeat(129)), false);
  });
});
